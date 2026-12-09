/* AR Tugas — js/tasks.js
 * Lapis logika murni: tanpa DOM, tanpa localStorage.
 * Bisa dipakai di browser (window.ARTasks) dan di Node (module.exports).
 */
(function (global) {
  'use strict';

  var FILTERS = ['semua', 'aktif', 'selesai'];

  /* Batas panjang judul — sama dengan maxlength=200 di UI dan batas
   * yang ditegakkan store.js saat impor. */
  var MAX_TITLE = 200;

  function makeId() {
    return (
      't' +
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function cleanTitle(title) {
    if (typeof title !== 'string') return '';
    return title.trim();
  }

  /* Buat satu objek tugas. Judul kosong/spasi saja -> null.
   * Judul lebih dari MAX_TITLE karakter (setelah dipangkas) -> null,
   * gaya penolakan yang sama seperti judul kosong. */
  function createTask(title) {
    var t = cleanTitle(title);
    if (!t || t.length > MAX_TITLE) return null;
    return {
      id: makeId(),
      title: t,
      done: false,
      createdAt: Date.now(),
    };
  }

  /* Tambah tugas ke daftar (mengembalikan daftar BARU, tidak mengubah aslinya).
   * Judul kosong -> daftar dikembalikan apa adanya. */
  function addTask(list, title) {
    var task = createTask(title);
    var out = Array.isArray(list) ? list.slice() : [];
    if (task) out.push(task);
    return out;
  }

  /* Ubah judul tugas berdasarkan id. Judul kosong atau lebih dari
   * MAX_TITLE karakter -> tidak diubah. */
  function editTask(list, id, title) {
    var t = cleanTitle(title);
    var src = Array.isArray(list) ? list : [];
    return src.map(function (task) {
      if (task.id !== id || !t || t.length > MAX_TITLE) return task;
      return {
        id: task.id,
        title: t,
        done: task.done,
        createdAt: task.createdAt,
      };
    });
  }

  /* Hapus tugas berdasarkan id. */
  function removeTask(list, id) {
    var src = Array.isArray(list) ? list : [];
    return src.filter(function (task) {
      return task.id !== id;
    });
  }

  /* Balik status selesai tugas berdasarkan id. */
  function toggleTask(list, id) {
    var src = Array.isArray(list) ? list : [];
    return src.map(function (task) {
      if (task.id !== id) return task;
      return {
        id: task.id,
        title: task.title,
        done: !task.done,
        createdAt: task.createdAt,
      };
    });
  }

  /* Saring daftar: 'semua' | 'aktif' | 'selesai'. Filter tak dikenal -> semua. */
  function filterTasks(list, filter) {
    var src = Array.isArray(list) ? list : [];
    if (filter === 'aktif') {
      return src.filter(function (t) {
        return !t.done;
      });
    }
    if (filter === 'selesai') {
      return src.filter(function (t) {
        return t.done;
      });
    }
    return src.slice();
  }

  /* Hitung tugas yang belum selesai. */
  function countActive(list) {
    var src = Array.isArray(list) ? list : [];
    return src.reduce(function (n, t) {
      return n + (t.done ? 0 : 1);
    }, 0);
  }

  var api = {
    FILTERS: FILTERS,
    MAX_TITLE: MAX_TITLE,
    makeId: makeId,
    createTask: createTask,
    addTask: addTask,
    editTask: editTask,
    removeTask: removeTask,
    toggleTask: toggleTask,
    filterTasks: filterTasks,
    countActive: countActive,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.ARTasks = api;
})(typeof window !== 'undefined' ? window : globalThis);
