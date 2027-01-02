/** Skrip Google Apps Script yang ditempel ABH di akun Google-nya. Hanya membuat & memperbarui file di folder "HERMES". */
export const buatSkrip = (kunci: string) => `/**
 * HERMES ke Google Drive.
 * Menerima laporan dari HERMES dan menyimpannya di folder "HERMES" di Drive Anda.
 * Jangan bagikan isi skrip ini: KUNCI adalah kata sandi antara HERMES dan skrip ini.
 */
var KUNCI = '${kunci}';
var AKAR = 'HERMES';

function doPost(e) {
  try {
    var p = JSON.parse(e.postData.contents);
    if (p.kunci !== KUNCI) return jawab({ ok: false, error: 'Kunci tidak cocok. Salin ulang skrip dari HERMES.' });
    if (p.aksi === 'tes') return jawab({ ok: true, folderUrl: folder([]).getUrl() });
    if (p.aksi === 'simpan') return jawab(simpan(p));
    return jawab({ ok: false, error: 'Perintah tidak dikenal' });
  } catch (err) {
    return jawab({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doGet() {
  return ContentService.createTextOutput('Skrip HERMES aktif. Salin alamat halaman ini ke HERMES.');
}

function simpan(p) {
  var tujuan = folder(p.folder);
  var blob = Utilities.newBlob(Utilities.base64Decode(p.isi), p.mime, p.nama);
  var file = tujuan.createFile(blob);
  // Versi lama laporan yang sama dipindah ke Sampah (masih bisa dipulihkan 30 hari).
  if (p.lama) {
    try {
      DriveApp.getFileById(p.lama).setTrashed(true);
    } catch (abaikan) {}
  }
  return { ok: true, id: file.getId(), url: file.getUrl() };
}

/** Folder HERMES / SPBU / bulan / jenis laporan; dibuat bila belum ada. */
function folder(jalur) {
  var kunci = LockService.getScriptLock();
  kunci.waitLock(30000);
  try {
    var f = cari(DriveApp.getRootFolder(), AKAR);
    for (var i = 0; i < jalur.length; i++) f = cari(f, String(jalur[i]));
    return f;
  } finally {
    kunci.releaseLock();
  }
}

function cari(induk, nama) {
  var ada = induk.getFoldersByName(nama);
  while (ada.hasNext()) {
    var f = ada.next();
    if (!f.isTrashed()) return f;
  }
  return induk.createFolder(nama);
}

function jawab(x) {
  return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
}
`
