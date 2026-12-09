/* AR Tugas — js/app.js
 * Lapis tampilan: hanya mengikat DOM ke tasks.js (logika) dan store.js (data).
 * Tidak menyimpan data sendiri; setiap perubahan: ubah via tasks.js -> simpan
 * via store.js -> render ulang.
 */
(function () {
  'use strict';

  var T = window.ARTasks;
  var S = window.ARStore;

  var state = {
    tasks: [],
    filter: 'semua',
    editingId: null,
  };

  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function cacheEls() {
    els.count = $('taskCount');
    els.list = $('taskList');
    els.empty = $('emptyState');
    els.emptyText = $('emptyText');
    els.fab = $('fabAdd');
    els.addSheet = $('addSheet');
    els.addInput = $('addInput');
    els.addSave = $('addSave');
    els.addCancel = $('addCancel');
    els.editSheet = $('editSheet');
    els.editInput = $('editInput');
    els.editSave = $('editSave');
    els.editDelete = $('editDelete');
    els.editCancel = $('editCancel');
    els.menuBtn = $('menuBtn');
    els.menu = $('menuSheet');
    els.menuExport = $('menuExport');
    els.menuImport = $('menuImport');
    els.menuUsage = $('menuUsage');
    els.menuClose = $('menuClose');
    els.importFile = $('importFile');
    els.backdrop = $('backdrop');
    els.toast = $('toast');
    els.chips = Array.prototype.slice.call(
      document.querySelectorAll('.chip')
    );
  }

  /* ---------- util tampilan ---------- */

  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('show');
    }, 2600);
  }

  function openSheet(sheet) {
    closeSheets();
    els.backdrop.hidden = false;
    sheet.hidden = false;
  }

  function closeSheets() {
    els.backdrop.hidden = true;
    els.addSheet.hidden = true;
    els.editSheet.hidden = true;
    els.menu.hidden = true;
    state.editingId = null;
  }

  /* ---------- data ---------- */

  function persist() {
    try {
      S.save(state.tasks);
    } catch (e) {
      toast('Gagal menyimpan: ' + e.message);
    }
  }

  function loadInitial() {
    try {
      state.tasks = S.load();
    } catch (e) {
      state.tasks = [];
    }
  }

  /* ---------- render ---------- */

  function render() {
    var active = T.countActive(state.tasks);
    els.count.textContent =
      active === 0
        ? 'Tidak ada tugas aktif'
        : active + ' tugas aktif';

    els.chips.forEach(function (chip) {
      var f = chip.getAttribute('data-filter');
      chip.classList.toggle('chip-active', f === state.filter);
      chip.setAttribute('aria-pressed', f === state.filter ? 'true' : 'false');
    });

    var visible = T.filterTasks(state.tasks, state.filter);
    els.list.innerHTML = '';

    visible.forEach(function (task) {
      var li = document.createElement('li');
      li.className = 'task' + (task.done ? ' task-done' : '');

      var label = document.createElement('label');
      label.className = 'task-check';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = task.done;
      cb.setAttribute('aria-label', 'Tandai selesai: ' + task.title);
      cb.addEventListener('change', function () {
        state.tasks = T.toggleTask(state.tasks, task.id);
        persist();
        render();
      });
      var box = document.createElement('span');
      box.className = 'box';
      box.setAttribute('aria-hidden', 'true');
      label.appendChild(cb);
      label.appendChild(box);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'task-title';
      btn.textContent = task.title;
      btn.addEventListener('click', function () {
        openEdit(task);
      });

      li.appendChild(label);
      li.appendChild(btn);
      els.list.appendChild(li);
    });

    if (visible.length === 0) {
      els.empty.hidden = false;
      if (state.tasks.length === 0) {
        els.emptyText.textContent =
          'Belum ada tugas. Ketuk tombol + untuk menambah tugas pertama.';
      } else if (state.filter === 'aktif') {
        els.emptyText.textContent = 'Tidak ada tugas aktif. Semua sudah selesai.';
      } else if (state.filter === 'selesai') {
        els.emptyText.textContent = 'Belum ada tugas yang selesai.';
      } else {
        els.emptyText.textContent = 'Belum ada tugas.';
      }
    } else {
      els.empty.hidden = true;
    }
  }

  /* ---------- tambah ---------- */

  function openAdd() {
    els.addInput.value = '';
    openSheet(els.addSheet);
    setTimeout(function () {
      els.addInput.focus();
    }, 50);
  }

  function saveAdd() {
    var title = els.addInput.value;
    if (!title || !title.trim()) {
      toast('Judul tugas tidak boleh kosong.');
      els.addInput.focus();
      return;
    }
    state.tasks = T.addTask(state.tasks, title);
    persist();
    closeSheets();
    render();
    toast('Tugas ditambahkan.');
  }

  /* ---------- edit ---------- */

  function openEdit(task) {
    state.editingId = task.id;
    els.editInput.value = task.title;
    openSheet(els.editSheet);
    /* openSheet mereset editingId lewat closeSheets; set ulang di sini. */
    state.editingId = task.id;
    setTimeout(function () {
      els.editInput.focus();
      els.editInput.select();
    }, 50);
  }

  function saveEdit() {
    var id = state.editingId;
    if (!id) return;
    var title = els.editInput.value;
    if (!title || !title.trim()) {
      toast('Judul tugas tidak boleh kosong.');
      els.editInput.focus();
      return;
    }
    state.tasks = T.editTask(state.tasks, id, title);
    persist();
    closeSheets();
    render();
    toast('Tugas diperbarui.');
  }

  function deleteEditing() {
    var id = state.editingId;
    if (!id) return;
    state.tasks = T.removeTask(state.tasks, id);
    persist();
    closeSheets();
    render();
    toast('Tugas dihapus.');
  }

  /* ---------- ekspor / impor ---------- */

  function doExport() {
    var text = S.exportJSON(state.tasks);
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = 'ar-tugas-cadangan-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    closeSheets();
    toast('Cadangan diunduh.');
  }

  function doImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var list = S.importJSON(String(reader.result || ''));
        /* Konfirmasi wajib sebelum impor menimpa data yang ada —
         * termasuk impor daftar kosong di atas daftar yang terisi.
         * Batal -> tidak ada perubahan sama sekali. Daftar saat ini
         * kosong -> impor langsung berjalan tanpa konfirmasi. */
        if (state.tasks.length > 0) {
          var ok = window.confirm(
            'Impor akan MENGGANTI ' +
              state.tasks.length +
              ' tugas yang ada dengan ' +
              list.length +
              ' tugas dari berkas cadangan. Lanjutkan?'
          );
          if (!ok) {
            toast('Impor dibatalkan. Data lama tetap utuh.');
            return;
          }
        }
        state.tasks = list;
        persist();
        state.filter = 'semua';
        closeSheets();
        render();
        toast('Impor berhasil: ' + list.length + ' tugas dipulihkan.');
      } catch (e) {
        /* Data lama TIDAK diubah: impor gagal tidak menghapus apa pun. */
        toast('Impor gagal. ' + e.message + ' Data lama tetap utuh.');
      }
    };
    reader.onerror = function () {
      toast('Impor gagal: berkas tidak bisa dibaca. Data lama tetap utuh.');
    };
    reader.readAsText(file);
  }

  function showUsage() {
    var bytes = 0;
    try {
      bytes = S.usageBytes();
    } catch (e) {
      bytes = 0;
    }
    var kb = (bytes / 1024).toFixed(1);
    els.menuUsage.textContent =
      'Pemakaian penyimpanan: ±' + kb + ' KB dari ±5 MB. ' +
      state.tasks.length + ' tugas tersimpan.';
  }

  /* ---------- ikat peristiwa ---------- */

  function bind() {
    els.fab.addEventListener('click', openAdd);
    els.addSave.addEventListener('click', saveAdd);
    els.addCancel.addEventListener('click', closeSheets);
    els.addInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') saveAdd();
    });

    els.editSave.addEventListener('click', saveEdit);
    els.editDelete.addEventListener('click', deleteEditing);
    els.editCancel.addEventListener('click', closeSheets);
    els.editInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') saveEdit();
    });

    els.chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = chip.getAttribute('data-filter') || 'semua';
        render();
      });
    });

    els.menuBtn.addEventListener('click', function () {
      showUsage();
      openSheet(els.menu);
    });
    els.menuClose.addEventListener('click', closeSheets);
    els.menuExport.addEventListener('click', doExport);
    els.menuImport.addEventListener('click', function () {
      els.importFile.value = '';
      els.importFile.click();
    });
    els.importFile.addEventListener('change', function () {
      var f = els.importFile.files && els.importFile.files[0];
      doImportFile(f);
    });

    els.backdrop.addEventListener('click', closeSheets);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeSheets();
    });
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {
          /* Aplikasi tetap jalan tanpa service worker (mode online). */
        });
      });
    }
  }

  function init() {
    cacheEls();
    loadInitial();
    bind();
    render();
    registerSW();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
