/**
 * Sistem Pemantauan Siswa SMK Negeri Bojonggambir - backend Apps Script.
 * Database: Google Sheets tempat skrip ini dipasang. Bila skrip berdiri sendiri,
 * spreadsheet database dibuat otomatis saat setup().
 * Jalankan fungsi setup() satu kali, lalu deploy sebagai Aplikasi Web.
 */
// Opsional: isi dengan ID spreadsheet yang sudah ada. Biasanya cukup dikosongkan.
const ID_SPREADSHEET = '';
const KELAS = ['X DKV 1','X DKV 2','X APHP','XI DKV 1','XI DKV 2','XI APHP','XII DKV 1','XII DKV 2','XII DKV 3','XII APHP'];
const TABEL = {
  siswa:       ['id','nis','nisn','nama','jk','kelas','wali','hp','status','contoh'],
  presensi:    ['id','tanggal','kelas','isi'],
  pelanggaran: ['id','siswaId','tanggal','jenis','kategori','poin','keterangan','petugas','dibuatOleh'],
  prestasi:    ['id','siswaId','tanggal','kegiatan','tingkat','peringkat','dibuatOleh'],
  pembinaan:   ['id','siswaId','tanggal','tindakan','catatan','status','petugas','dibuatOleh'],
  izin:        ['id','siswaId','tanggal','tipe','alasan','jamKeluar','jamKembali','guru','dibuatOleh']
};
const BACA = {
  admin: Object.keys(TABEL), bk: Object.keys(TABEL), wali: Object.keys(TABEL),
  piket: ['siswa','presensi','pelanggaran','izin']
};
const TULIS = {
  admin: Object.keys(TABEL),
  bk:    ['pelanggaran','prestasi','pembinaan'],
  wali:  ['presensi','pelanggaran','prestasi','pembinaan','izin'],
  piket: ['presensi','pelanggaran','izin']
};

/* ---------- Pemasangan (dijalankan dari editor) ---------- */
function setup() {
  Logger.log('Database: ' + ss_().getUrl());
  Object.keys(TABEL).forEach(sheet_);
  sheet_('pengaturan');
  const p = props_();
  if (!p.getProperty('SALT')) p.setProperty('SALT', Utilities.getUuid());
  if (!p.getProperty('PIN_admin')) resetPinAdmin();
  else Logger.log('Sudah terpasang. Lupa PIN Admin? Jalankan resetPinAdmin().');
}
function resetPinAdmin() {
  const p = props_();
  if (!p.getProperty('SALT')) p.setProperty('SALT', Utilities.getUuid());
  const angka = Utilities.getUuid().replace(/\D/g, '') + '48151623';
  const pin = angka.slice(0, 8);
  p.setProperty('PIN_admin', hash_('admin', pin));
  CacheService.getScriptCache().remove('gagal_admin');
  Logger.log('PIN Admin Kesiswaan: ' + pin + '  (catat, lalu ganti dari menu Pengaturan)');
}

/* ---------- Pintu masuk web ---------- */
function doGet() { return json_({ ok: true, pesan: 'API Pemantauan Siswa aktif.' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.aksi === 'login') return json_(withLock_(() => login_(q)));
    const user = auth_(q.token);
    const aksi = { muat: muat_, simpan: simpan_, hapus: hapus_, presensi: presensi_,
      pengaturan: pengaturan_, pin: pin_, akun: akun_, pulihkan: pulihkan_, keluar: keluar_ };
    if (!Object.prototype.hasOwnProperty.call(aksi, q.aksi)) throw new Error('Aksi tidak dikenal.');
    return json_(withLock_(() => aksi[q.aksi](q, user)));
  } catch (err) {
    return json_({ ok: false, pesan: String(err.message || err), sesi: err.sesi === true });
  }
}

/* ---------- Akun dan sesi ---------- */
function peranAkun_(akun) {
  if (akun === 'admin' || akun === 'bk' || akun === 'piket') return { akun: akun, peran: akun, kelas: '' };
  const kelas = String(akun).replace(/^wali:/, '');
  if (String(akun).indexOf('wali:') === 0 && KELAS.indexOf(kelas) >= 0) return { akun: akun, peran: 'wali', kelas: kelas };
  throw new Error('Akun tidak dikenal.');
}
function login_(q) {
  const user = peranAkun_(q.akun);
  const cache = CacheService.getScriptCache();
  const kunci = 'gagal_' + user.akun;
  const gagal = Number(cache.get(kunci) || 0);
  if (gagal >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  const h = props_().getProperty('PIN_' + user.akun);
  if (!h) throw new Error('PIN akun ini belum dibuat. Hubungi Admin Kesiswaan.');
  if (h !== hash_(user.akun, String(q.pin))) {
    cache.put(kunci, String(gagal + 1), 900);
    throw new Error('PIN salah.');
  }
  cache.remove(kunci);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('sesi_' + token, JSON.stringify({ akun: user.akun, h: h }), 21600);
  return { ok: true, token: token, user: user };
}
function auth_(token) {
  const s = token && CacheService.getScriptCache().get('sesi_' + token);
  if (s) {
    const d = JSON.parse(s);
    if (props_().getProperty('PIN_' + d.akun) === d.h) return peranAkun_(d.akun);
  }
  const err = new Error('Sesi berakhir. Silakan masuk kembali.');
  err.sesi = true;
  throw err;
}
function keluar_(q) { CacheService.getScriptCache().remove('sesi_' + q.token); return { ok: true }; }
function pin_(q, user) {
  wajibAdmin_(user);
  const target = peranAkun_(q.akun);
  if (!/^\d{6,12}$/.test(String(q.pin))) throw new Error('PIN harus 6-12 angka.');
  const h = hash_(target.akun, String(q.pin));
  props_().setProperty('PIN_' + target.akun, h);
  CacheService.getScriptCache().remove('gagal_' + target.akun);
  // Admin yang mengganti PIN sendiri tetap masuk.
  if (target.akun === user.akun) CacheService.getScriptCache().put('sesi_' + q.token, JSON.stringify({ akun: user.akun, h: h }), 21600);
  return { ok: true };
}
function akun_(q, user) {
  wajibAdmin_(user);
  const semua = ['admin','bk','piket'].concat(KELAS.map(k => 'wali:' + k));
  return { ok: true, akun: semua.map(a => ({ akun: a, ada: !!props_().getProperty('PIN_' + a) })) };
}

/* ---------- Data ---------- */
function muat_(q, user) {
  const data = {};
  const siswa = baca_('siswa').filter(s => user.peran !== 'wali' || s.kelas === user.kelas);
  const ids = himpunan_(siswa);
  Object.keys(TABEL).forEach(t => {
    if (BACA[user.peran].indexOf(t) < 0) data[t] = [];
    else if (t === 'siswa') data[t] = user.peran === 'piket' ? siswa.map(s => Object.assign({}, s, { wali: '', hp: '' })) : siswa;
    else if (t === 'presensi') {
      data[t] = baca_(t).map(r => {
        if (user.peran !== 'wali') return r;
        const isi = {};
        Object.keys(r.isi).forEach(id => { if (ids[id]) isi[id] = r.isi[id]; });
        return Object.assign({}, r, { isi: isi });
      }).filter(r => Object.keys(r.isi).length);
    } else data[t] = baca_(t).filter(r => user.peran !== 'wali' || ids[r.siswaId]);
  });
  return { ok: true, data: data, pengaturan: bacaPengaturan_() };
}

function simpan_(q, user) {
  const t = q.tabel;
  cekTulis_(user, t);
  if (t === 'presensi') throw new Error('Gunakan aksi presensi.');
  if (!Array.isArray(q.rows) || !q.rows.length) throw new Error('Tidak ada data.');
  const lama = baca_(t);
  const posisi = indeks_(lama);
  const siswa = petaSiswa_();
  const jenis = (bacaPengaturan_() || {}).jenis || [];
  const hasil = q.rows.map(r => {
    const baru = bersih_(t, r);
    const ada = Object.prototype.hasOwnProperty.call(posisi, baru.id) ? lama[posisi[baru.id]] : null;
    if (t !== 'siswa') {
      cekSiswa_(siswa, baru.siswaId, user);
      if (ada) { cekSiswa_(siswa, ada.siswaId, user); cekMilik_(user, t, ada); }
      baru.dibuatOleh = ada ? ada.dibuatOleh : user.akun;
      if (t === 'pelanggaran' && user.peran !== 'admin') {
        // Kategori dan poin mengikuti daftar resmi, bukan kiriman perangkat.
        const j = jenis.filter(x => x.nama === baru.jenis)[0];
        if (j) { baru.kategori = j.kategori; baru.poin = Number(j.poin) || 0; }
        else if (ada && ada.jenis === baru.jenis) { baru.kategori = ada.kategori; baru.poin = ada.poin; }
        else throw new Error('Jenis pelanggaran tidak ada dalam daftar.');
      }
    }
    if (ada) lama[posisi[baru.id]] = baru;
    else { posisi[baru.id] = lama.length; lama.push(baru); }
    return baru;
  });
  if (t === 'siswa') cekNis_(lama);
  tulis_(t, lama);
  return { ok: true, rows: hasil };
}

function hapus_(q, user) {
  const t = q.tabel;
  cekTulis_(user, t);
  if (t === 'presensi') throw new Error('Presensi tidak dihapus, ubah statusnya.');
  const buang = {};
  (q.ids || []).forEach(id => { buang[String(id)] = true; });
  const lama = baca_(t);
  if (t !== 'siswa') {
    const siswa = petaSiswa_();
    lama.filter(r => buang[r.id]).forEach(r => { cekSiswa_(siswa, r.siswaId, user); cekMilik_(user, t, r); });
  }
  tulis_(t, lama.filter(r => !buang[r.id]));
  if (t === 'siswa') {
    ['pelanggaran','prestasi','pembinaan','izin'].forEach(x => tulis_(x, baca_(x).filter(r => !buang[r.siswaId])));
    const pr = baca_('presensi');
    pr.forEach(r => Object.keys(r.isi).forEach(id => { if (buang[id]) delete r.isi[id]; }));
    tulis_('presensi', pr.filter(r => Object.keys(r.isi).length));
  }
  return { ok: true };
}

/** Menggabungkan isian presensi, sehingga dua petugas tidak saling menimpa. */
function presensi_(q, user) {
  cekTulis_(user, 'presensi');
  if (KELAS.indexOf(q.kelas) < 0 || !tanggal_(q.tanggal)) throw new Error('Kelas atau tanggal tidak valid.');
  if (user.peran === 'wali' && q.kelas !== user.kelas) throw new Error('Wali kelas hanya untuk kelasnya sendiri.');
  const anggota = himpunan_(baca_('siswa').filter(s => s.kelas === q.kelas));
  const rows = baca_('presensi');
  const id = idPresensi_(q.kelas, q.tanggal);
  let row = rows.filter(r => r.id === id)[0];
  if (!row) { row = { id: id, tanggal: q.tanggal, kelas: q.kelas, isi: {} }; rows.push(row); }
  Object.keys(q.isi || {}).forEach(sid => {
    if (!anggota[sid]) throw new Error('Ada siswa yang bukan anggota kelas ini. Muat ulang data.');
    const v = q.isi[sid];
    if (['H','S','I','A','T'].indexOf(v) < 0) throw new Error('Status presensi tidak valid.');
    row.isi[sid] = v;
  });
  tulis_('presensi', rows);
  return { ok: true, row: row };
}

function pengaturan_(q, user) {
  wajibAdmin_(user);
  tulisPengaturan_(q.pengaturan);
  return { ok: true };
}

function pulihkan_(q, user) {
  wajibAdmin_(user);
  const siap = {};
  // Semua tabel diperiksa dahulu; tidak ada yang ditulis bila satu saja rusak.
  Object.keys(TABEL).forEach(t => {
    if (!q.data || !Array.isArray(q.data[t])) throw new Error('Berkas cadangan tidak lengkap: ' + t);
    siap[t] = q.data[t].map(r => bersih_(t, r));
  });
  cekNis_(siap.siswa);
  if (q.pengaturan) tulisPengaturan_(q.pengaturan);
  Object.keys(TABEL).forEach(t => tulis_(t, siap[t]));
  return { ok: true };
}

/* ---------- Validasi ---------- */
function bersih_(t, r) {
  const o = {};
  TABEL[t].forEach(k => {
    if (k === 'isi') {
      o.isi = {};
      Object.keys((r && r.isi) || {}).forEach(id => { if (/^[\w-]{3,60}$/.test(id) && /^[HSIAT]$/.test(r.isi[id])) o.isi[id] = r.isi[id]; });
    } else if (k === 'poin') o.poin = Math.max(0, Math.min(1000, Number(r.poin) || 0));
    else o[k] = String(r[k] == null ? '' : r[k]).slice(0, 1000);
  });
  if (t === 'presensi') {
    if (KELAS.indexOf(o.kelas) < 0 || !tanggal_(o.tanggal)) throw new Error('Data presensi tidak valid.');
    o.id = idPresensi_(o.kelas, o.tanggal);
    return o;
  }
  if (!/^[\w-]{3,60}$/.test(o.id)) throw new Error('ID tidak valid.');
  if (t === 'siswa') {
    if (!o.nama.trim() || !o.nis.trim()) throw new Error('NIS dan nama wajib diisi.');
    if (KELAS.indexOf(o.kelas) < 0) throw new Error('Kelas tidak dikenal: ' + o.kelas);
  } else if (!tanggal_(o.tanggal)) throw new Error('Tanggal tidak valid.');
  return o;
}
function tanggal_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); }
function idPresensi_(kelas, tgl) { return 'pr_' + kelas.replace(/ /g, '-') + '_' + tgl; }
function cekNis_(rows) {
  const ada = {};
  rows.forEach(s => {
    if (ada['n' + s.nis]) throw new Error('NIS ganda: ' + s.nis);
    ada['n' + s.nis] = true;
  });
}
function wajibAdmin_(user) { if (user.peran !== 'admin') throw new Error('Hanya Admin Kesiswaan.'); }
function cekTulis_(user, t) { if (TULIS[user.peran].indexOf(t) < 0) throw new Error('Anda tidak berhak mengubah data ini.'); }
function cekSiswa_(peta, id, user) {
  if (!Object.prototype.hasOwnProperty.call(peta, id)) throw new Error('Siswa tidak ditemukan.');
  if (user.peran === 'wali' && peta[id].kelas !== user.kelas) throw new Error('Siswa di luar kelas Anda.');
}
function cekMilik_(user, t, row) {
  if (user.peran === 'admin' || (user.peran === 'bk' && t === 'pembinaan')) return;
  if (row.dibuatOleh !== user.akun) throw new Error('Hanya pencatat atau Admin yang dapat mengubah catatan ini.');
}

/* ---------- Akses Sheets ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function ss_() {
  if (ID_SPREADSHEET) return SpreadsheetApp.openById(ID_SPREADSHEET);
  const aktif = SpreadsheetApp.getActiveSpreadsheet();
  if (aktif) return aktif;
  // Proyek Apps Script yang berdiri sendiri tidak punya spreadsheet aktif.
  const id = props_().getProperty('ID_SPREADSHEET');
  if (id) return SpreadsheetApp.openById(id);
  const baru = SpreadsheetApp.create('Database Pemantauan Siswa SMKN Bojonggambir');
  props_().setProperty('ID_SPREADSHEET', baru.getId());
  return baru;
}
function sheet_(nama) {
  const ss = ss_();
  let sh = ss.getSheetByName(nama);
  if (!sh) {
    sh = ss.insertSheet(nama);
    if (TABEL[nama]) sh.getRange(1, 1, 1, TABEL[nama].length).setValues([TABEL[nama]]);
  }
  return sh;
}
function baca_(t) {
  const sh = sheet_(t), n = sh.getLastRow() - 1, kol = TABEL[t];
  if (n < 1) return [];
  return sh.getRange(2, 1, n, kol.length).getValues().filter(v => v[0] !== '').map(v => {
    const o = {};
    kol.forEach((k, i) => {
      if (k === 'isi') o[k] = JSON.parse(v[i] || '{}');
      else if (k === 'poin') o[k] = Number(v[i]) || 0;
      else o[k] = String(v[i]);
    });
    return o;
  });
}
function tulis_(t, rows) {
  const sh = sheet_(t), kol = TABEL[t], lama = sh.getLastRow() - 1;
  const nilai = rows.map(r => kol.map(k => {
    const v = k === 'isi' ? JSON.stringify(r[k]) : String(r[k] == null ? '' : r[k]);
    // Awalan ' memaksa teks: angka nol di depan aman dan rumus tidak dijalankan.
    return v === '' ? '' : "'" + v;
  }));
  const kurang = nilai.length + 1 - sh.getMaxRows();
  if (kurang > 0) sh.insertRowsAfter(sh.getMaxRows(), kurang);
  if (nilai.length) sh.getRange(2, 1, nilai.length, kol.length).setValues(nilai);
  if (lama > nilai.length) sh.getRange(nilai.length + 2, 1, lama - nilai.length, kol.length).clearContent();
}
function bacaPengaturan_() {
  const v = sheet_('pengaturan').getRange(1, 1).getValue();
  return v ? JSON.parse(v) : null;
}
function tulisPengaturan_(p) {
  if (!p || typeof p !== 'object') throw new Error('Pengaturan tidak valid.');
  const s = JSON.stringify(p);
  if (s.length > 49000) throw new Error('Pengaturan terlalu besar. Gunakan logo yang lebih kecil.');
  sheet_('pengaturan').getRange(1, 1).setValue(s);
}

/* ---------- Alat bantu ---------- */
function hash_(akun, pin) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    props_().getProperty('SALT') + '|' + akun + '|' + pin, Utilities.Charset.UTF_8));
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function indeks_(rows) { const m = Object.create(null); rows.forEach((r, i) => { m[r.id] = i; }); return m; }
function petaSiswa_() { const m = Object.create(null); baca_('siswa').forEach(s => { m[s.id] = s; }); return m; }
function himpunan_(rows) { const m = Object.create(null); rows.forEach(r => { m[r.id] = true; }); return m; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
