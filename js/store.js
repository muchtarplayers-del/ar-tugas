/* AR Tugas — js/store.js
 * Lapis data: SATU-SATUNYA modul yang menyentuh localStorage.
 * - Kunci utama : "ar-tugas:v1"
 * - Kunci cadangan: "ar-tugas:v1:backup"
 * - Format simpan internal: amplop {app, version, savedAt, tasks:[...]}
 *   yang sama ditulis ke KEDUA kunci (cadangan dulu, lalu utama).
 * - Baca (load): kedua kunci diurai dan divalidasi; yang dipakai adalah
 *   amplop VALID dengan savedAt TERBESAR (seri -> kunci utama menang).
 *   Dengan begitu, bila tulis ke kunci utama gagal di tengah save()
 *   (mis. kuota penuh), salinan yang lebih baru di kunci cadangan tetap
 *   terpakai pada muat berikutnya — data baru tidak hilang diam-diam.
 * - Kompatibilitas mundur: nilai lama berupa array mentah (tanpa amplop)
 *   dihitung sebagai savedAt 0 dan tetap bisa dimuat.
 * - Id duplikat dalam daftar yang dibaca/diimpor diperbaiki secara
 *   deterministik: kemunculan pertama mempertahankan id-nya, duplikat
 *   berikutnya menerima id unik baru dari generator yang sama dengan
 *   createTask (ARTasks.makeId).
 * Bisa dipakai di browser (window.ARStore) dan di Node (module.exports)
 * dengan menyuntikkan objek storage mirip localStorage.
 */
(function (global) {
  'use strict';

  var KEY = 'ar-tugas:v1';
  var BACKUP_KEY = 'ar-tugas:v1:backup';
  var SCHEMA = 'ar-tugas';
  var VERSION = 1;

  /* Penjaga monoton savedAt: dua save dalam milidetik yang sama tidak
   * boleh menghasilkan savedAt seri (seri membuat kunci utama selalu
   * menang dan data baru di cadangan bisa kalah). Setiap save memakai
   * max(Date.now(), lastSavedAt + 1); parseStored menaikkan lastSavedAt
   * dari savedAt amplop mana pun yang terbaca, sehingga kemonotonan
   * bertahan melewati muat ulang. */
  var lastSavedAt = 0;

  function nextSavedAt() {
    var now = Date.now();
    var next = now > lastSavedAt ? now : lastSavedAt + 1;
    lastSavedAt = next;
    return next;
  }

  /* Batas panjang judul — sama dengan maxlength=200 di UI dan batas
   * di js/tasks.js (MAX_TITLE). */
  var MAX_TITLE = 200;

  /* Generator id baru: pakai generator yang sama dengan createTask
   * (ARTasks.makeId) bila tersedia; cadangan lokal memakai algoritma
   * yang identik. */
  function freshId() {
    var T = global.ARTasks;
    if (T && typeof T.makeId === 'function') return T.makeId();
    return (
      't' +
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8)
    );
  }

  /* ---------- validasi skema ---------- */

  function isValidTask(t) {
    return (
      t !== null &&
      typeof t === 'object' &&
      typeof t.id === 'string' &&
      t.id.length > 0 &&
      typeof t.title === 'string' &&
      t.title.trim().length > 0 &&
      t.title.trim().length <= MAX_TITLE &&
      typeof t.done === 'boolean' &&
      typeof t.createdAt === 'number' &&
      isFinite(t.createdAt)
    );
  }

  function isValidList(list) {
    return Array.isArray(list) && list.every(isValidTask);
  }

  /* Normalisasi daftar: hanya simpan field resmi, dan perbaiki id
   * duplikat secara deterministik — kemunculan pertama mempertahankan
   * id-nya; setiap duplikat berikutnya menerima id unik baru. */
  function normalizeList(list) {
    var seen = {};
    return list.map(function (t) {
      var id = t.id;
      if (seen[id]) {
        do {
          id = freshId();
        } while (seen[id]);
      }
      seen[id] = true;
      return {
        id: id,
        title: t.title,
        done: t.done,
        createdAt: t.createdAt,
      };
    });
  }

  /* Urai teks tersimpan menjadi { tasks, savedAt } atau null.
   * - Amplop {app?, version?, savedAt?, tasks:[...]}: field app/version
   *   yang HADIR harus cocok ("ar-tugas" / versi yang didukung); field
   *   yang absen diterima. savedAt yang tidak sah dihitung 0.
   * - Array mentah (format lama): savedAt 0. */
  function parseStored(text) {
    if (typeof text !== 'string' || !text.trim()) return null;
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return null;
    }
    var list = null;
    var savedAt = 0;
    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === 'object') {
      if (typeof data.app !== 'undefined' && data.app !== SCHEMA) {
        return null;
      }
      if (typeof data.version !== 'undefined' && data.version !== VERSION) {
        return null;
      }
      if (!Array.isArray(data.tasks)) return null;
      list = data.tasks;
      if (
        typeof data.savedAt === 'number' &&
        isFinite(data.savedAt) &&
        data.savedAt > 0
      ) {
        savedAt = data.savedAt;
        if (savedAt > lastSavedAt) lastSavedAt = savedAt;
      }
    } else {
      return null;
    }
    if (!isValidList(list)) return null;
    return { tasks: normalizeList(list), savedAt: savedAt };
  }

  /* Urai teks JSON menjadi daftar tugas yang valid.
   * Menerima amplop {app, version, tasks:[...]} atau array mentah.
   * Mengembalikan array tugas (id duplikat sudah diperbaiki), atau
   * null bila tidak valid. */
  function parseTaskData(text) {
    var parsed = parseStored(text);
    return parsed ? parsed.tasks : null;
  }

  /* Serialisasi internal untuk penyimpanan: amplop berisi cap waktu
   * simpan (savedAt, milidetik) agar load() bisa memilih salinan valid
   * yang paling baru di antara kedua kunci. */
  function serialize(list) {
    return JSON.stringify({
      app: SCHEMA,
      version: VERSION,
      savedAt: nextSavedAt(),
      tasks: list,
    });
  }

  /* ---------- buat store di atas storage tertentu ---------- */

  function createStore(storage) {
    if (!storage) {
      throw new Error('ARStore: objek storage wajib diberikan.');
    }

    function safeGet(key) {
      try {
        return storage.getItem(key);
      } catch (e) {
        return null;
      }
    }

    /* Simpan daftar tugas: amplop yang sama ditulis ke kunci cadangan
     * dulu, lalu kunci utama. Bila tulis utama gagal (mis. kuota),
     * error diteruskan ke pemanggil, TETAPI salinan baru di cadangan
     * memiliki savedAt lebih besar sehingga load() berikutnya tetap
     * mengambil data baru itu (lihat load). */
    function save(list) {
      if (!isValidList(list)) {
        throw new Error('Data tugas tidak valid, penyimpanan dibatalkan.');
      }
      var text = serialize(list);
      storage.setItem(BACKUP_KEY, text);
      storage.setItem(KEY, text);
      return true;
    }

    /* Muat daftar tugas: pilih amplop VALID dengan savedAt terbesar
     * dari kedua kunci (seri -> kunci utama). Bila pemenangnya adalah
     * cadangan, kunci utama disembuhkan dengan menyalin teks pemenang.
     * Kedua kunci rusak/kosong -> daftar kosong. Tidak pernah melempar
     * error. */
    function load() {
      var mainRaw = safeGet(KEY);
      var backupRaw = safeGet(BACKUP_KEY);
      var main = parseStored(mainRaw);
      var backup = parseStored(backupRaw);
      if (!main && !backup) return [];
      var winner;
      var winnerRaw;
      var winnerIsBackup = false;
      if (main && backup) {
        if (backup.savedAt > main.savedAt) {
          winner = backup;
          winnerRaw = backupRaw;
          winnerIsBackup = true;
        } else {
          winner = main;
          winnerRaw = mainRaw;
        }
      } else if (main) {
        winner = main;
        winnerRaw = mainRaw;
      } else {
        winner = backup;
        winnerRaw = backupRaw;
        winnerIsBackup = true;
      }
      if (winnerIsBackup && winnerRaw) {
        /* Sembuhkan kunci utama dari salinan pemenang agar konsisten. */
        try {
          storage.setItem(KEY, winnerRaw);
        } catch (e) {
          /* abaikan: data tetap terbaca dari cadangan */
        }
      }
      return winner.tasks;
    }

    /* Ekspor daftar menjadi teks JSON yang rapi untuk diunduh.
     * Format EKSTERNAL ekspor tidak berubah: {app, version, exportedAt,
     * tasks} — amplop savedAt hanya format internal penyimpanan. */
    function exportJSON(list) {
      var src = Array.isArray(list) ? list : [];
      return JSON.stringify(
        {
          app: SCHEMA,
          version: VERSION,
          exportedAt: new Date().toISOString(),
          tasks: src,
        },
        null,
        2
      );
    }

    /* Pemeriksaan awal impor untuk pesan error yang spesifik:
     * penanda aplikasi/versi yang tidak cocok, dan judul yang melebihi
     * batas. Mengembalikan string pesan error, atau null bila lolos. */
    function importProblem(text) {
      if (typeof text !== 'string' || !text.trim()) return null;
      var data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        return null; /* bukan JSON: ditangani pesan umum di importJSON */
      }
      var list = null;
      if (Array.isArray(data)) {
        list = data;
      } else if (data && typeof data === 'object') {
        if (typeof data.app !== 'undefined' && data.app !== SCHEMA) {
          return (
            'Berkas ini bukan cadangan AR Tugas (penanda aplikasi: "' +
            String(data.app) +
            '").'
          );
        }
        if (typeof data.version !== 'undefined' && data.version !== VERSION) {
          return (
            'Versi cadangan tidak didukung (versi ' +
            String(data.version) +
            '); AR Tugas mendukung versi ' +
            VERSION +
            '.'
          );
        }
        if (Array.isArray(data.tasks)) list = data.tasks;
      }
      if (list) {
        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (
            t &&
            typeof t.title === 'string' &&
            t.title.trim().length > MAX_TITLE
          ) {
            return (
              'Ada judul tugas yang melebihi batas ' +
              MAX_TITLE +
              ' karakter; persingkat dulu lalu impor lagi.'
            );
          }
        }
      }
      return null;
    }

    /* Impor dari teks JSON. Mengembalikan daftar tugas baru bila valid
     * (id duplikat sudah diperbaiki). Melempar Error dengan pesan jelas
     * bila tidak valid — pemanggil TIDAK menyimpan apa pun sebelum
     * fungsi ini berhasil, sehingga data lama tidak pernah terhapus
     * oleh impor yang gagal. */
    function importJSON(text) {
      var problem = importProblem(text);
      if (problem) {
        throw new Error(problem);
      }
      var list = parseTaskData(text);
      if (!list) {
        throw new Error(
          'Berkas impor tidak valid: bukan cadangan AR Tugas atau isinya rusak.'
        );
      }
      return list;
    }

    /* Perkiraan pemakaian storage untuk kunci aplikasi ini (byte). */
    function usageBytes() {
      var total = 0;
      [KEY, BACKUP_KEY].forEach(function (k) {
        try {
          var v = storage.getItem(k);
          if (v) total += k.length + v.length;
        } catch (e) {
          /* abaikan */
        }
      });
      return total;
    }

    return {
      KEY: KEY,
      BACKUP_KEY: BACKUP_KEY,
      save: save,
      load: load,
      exportJSON: exportJSON,
      importJSON: importJSON,
      usageBytes: usageBytes,
      isValidList: isValidList,
    };
  }

  /* Store bawaan memakai localStorage peramban bila tersedia. */
  var defaultStore = null;
  if (typeof global.localStorage !== 'undefined') {
    try {
      defaultStore = createStore(global.localStorage);
    } catch (e) {
      defaultStore = null;
    }
  }

  var api = {
    KEY: KEY,
    BACKUP_KEY: BACKUP_KEY,
    MAX_TITLE: MAX_TITLE,
    createStore: createStore,
    parseTaskData: parseTaskData,
    isValidList: isValidList,
  };
  if (defaultStore) {
    api.save = defaultStore.save;
    api.load = defaultStore.load;
    api.exportJSON = defaultStore.exportJSON;
    api.importJSON = defaultStore.importJSON;
    api.usageBytes = defaultStore.usageBytes;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.ARStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
