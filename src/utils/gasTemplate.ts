export function generateGasCode(): string {
  return `/**
 * SI BOLANG (SI BOCAH PETUALANG JELAJAH NEGERI)
 * Google Apps Script (GAS) — Pembangkit Sheet Otomatis, Lampiran PDF/DOC, & Sinkronisasi Real-Time
 *
 * Cara Pasang:
 * 1. Buka Google Sheets baru (sheets.new)
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script
 * 3. Hapus semua kode lama, tempelkan seluruh kode ini, lalu Simpan (Ctrl+S)
 * 4. Jalankan fungsi setupSiBolangSheets() sekali untuk membuat 7 tab otomatis & izin simpan PDF
 * 5. Klik Terapkan (Deploy) -> Deployment Baru -> Jenis: Aplikasi Web (Web App)
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 6. Salin URL Web App dan tempelkan di Panel Guru -> Pengaturan Google Sheets
 */

function getOrCreatePdfFolder() {
  var folderName = 'Si Bolang - Lampiran Materi PDF';
  var folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(folderName);
}

function setupSiBolangSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var specs = [
    {
      name: 'Siswa',
      headers: ['ID', 'Nama', 'NISN', 'Kelas', 'Provinsi Saat Ini', 'Total Skor', 'Waktu (Detik)', 'Kuis Selesai', 'Akurasi (%)', 'Status Selesai', 'Terakhir Aktif']
    },
    {
      name: 'Provinsi',
      headers: ['Urutan', 'ID', 'Nama Provinsi', 'Ibu Kota', 'Pulau', 'Rumah Adat', 'Pakaian Adat', 'Senjata Tradisional', 'Makanan Khas', 'Tarian Daerah', 'Bahasa Daerah', 'Sejarah Singkat', 'Budaya Khas', 'Nama Dokumen PDF/DOC', 'Tautan File Materi']
    },
    {
      name: 'Lampiran_Materi',
      headers: ['Urutan Provinsi', 'ID Provinsi', 'Nama Provinsi', 'Nama File PDF/DOC', 'Ukuran (KB)', 'Tautan File Aplikasi', 'Link Google Drive (PDF Tersimpan)', 'Status Sinkron', 'Diperbarui']
    },
    {
      name: 'Kuis',
      headers: ['ID Kuis', 'ID Provinsi', 'Kategori', 'Pertanyaan', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Indeks Benar (0-3)', 'Penjelasan']
    },
    {
      name: 'Skor_Leaderboard',
      headers: ['Peringkat', 'Nama Siswa', 'NISN', 'Kelas', 'Skor Total', 'Waktu Pengerjaan (Detik)', 'Provinsi Dicapai', 'Tanggal Selesai']
    },
    {
      name: 'Laporan_Mingguan',
      headers: ['Nama Siswa', 'NISN', 'Tanggal', 'Hari', 'Skor Harian', 'Provinsi Diselesaikan', 'Akurasi (%)']
    },
    {
      name: 'Obrolan',
      headers: ['ID Pesan', 'Pengirim', 'Peran', 'Provinsi Urutan', 'Isi Pesan', 'Waktu']
    }
  ];

  specs.forEach(function(spec) {
    var sheet = ss.getSheetByName(spec.name);
    if (!sheet) {
      sheet = ss.insertSheet(spec.name);
    }
    var range = sheet.getRange(1, 1, 1, spec.headers.length);
    range.setValues([spec.headers]);
    range.setBackground('#4A2E1B');
    range.setFontColor('#FDF6E9');
    range.setFontWeight('bold');
    sheet.setFrozenRows(1);
  });

  // Inisialisasi folder Google Drive untuk penyimpanan PDF terlampir
  try {
    getOrCreatePdfFolder();
  } catch (e) {}

  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }
}

function writeTable(ss, sheetName, headers, rows) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clearContents();
  var allRows = [headers].concat(rows || []);
  if (allRows.length > 0) {
    sheet.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#4A2E1B');
    headerRange.setFontColor('#FDF6E9');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
}

function syncAttachmentsWithDrive(ss, attachments) {
  var headers = ['Urutan Provinsi', 'ID Provinsi', 'Nama Provinsi', 'Nama File PDF/DOC', 'Ukuran (KB)', 'Tautan File Aplikasi', 'Link Google Drive (PDF Tersimpan)', 'Status Sinkron', 'Diperbarui'];
  var sheet = ss.getSheetByName('Lampiran_Materi');
  if (!sheet) {
    sheet = ss.insertSheet('Lampiran_Materi');
  }

  // Baca data lama agar file Drive tidak terduplikasi jika sudah tersimpan sebelumnya
  var existingDriveMap = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var oldValues = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    oldValues.forEach(function(r) {
      var key = String(r[1]) + '|' + String(r[3]);
      if (r[6] && String(r[6]).indexOf('http') === 0) {
        existingDriveMap[key] = String(r[6]);
      }
    });
  }

  var folder = null;
  try {
    folder = getOrCreatePdfFolder();
  } catch (e) {
    folder = null;
  }

  var rows = (attachments || []).map(function(att) {
    var key = String(att.provinceId) + '|' + String(att.fileName);
    var driveUrl = existingDriveMap[key] || '';
    var statusText = 'Tautan Tercatat';

    if (!driveUrl && folder && att.base64Data) {
      try {
        var bytes = Utilities.base64Decode(att.base64Data);
        var targetName = 'Prov_' + att.provinceOrder + '_' + att.provinceName + '_' + att.fileName;
        var existingFiles = folder.getFilesByName(targetName);
        var driveFile;
        if (existingFiles.hasNext()) {
          driveFile = existingFiles.next();
        } else {
          var blob = Utilities.newBlob(bytes, att.mimeType || 'application/pdf', targetName);
          driveFile = folder.createFile(blob);
        }
        driveUrl = driveFile.getUrl();
        statusText = 'File Tersimpan di Drive & Sheet';
      } catch (err) {
        statusText = 'Tautan Aplikasi Tercatat';
      }
    } else if (driveUrl) {
      statusText = 'File Tersimpan di Drive & Sheet';
    }

    return [
      att.provinceOrder,
      att.provinceId,
      att.provinceName,
      att.fileName,
      att.sizeKb,
      att.appFileUrl,
      driveUrl || att.appFileUrl,
      statusText,
      att.updatedAt
    ];
  });

  writeTable(ss, 'Lampiran_Materi', headers, rows);
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    setupSiBolangSheets();

    if (payload.siswa) {
      writeTable(ss, 'Siswa',
        ['ID', 'Nama', 'NISN', 'Kelas', 'Provinsi Saat Ini', 'Total Skor', 'Waktu (Detik)', 'Kuis Selesai', 'Akurasi (%)', 'Status Selesai', 'Terakhir Aktif'],
        payload.siswa
      );
    }
    if (payload.provinsi) {
      writeTable(ss, 'Provinsi',
        ['Urutan', 'ID', 'Nama Provinsi', 'Ibu Kota', 'Pulau', 'Rumah Adat', 'Pakaian Adat', 'Senjata Tradisional', 'Makanan Khas', 'Tarian Daerah', 'Bahasa Daerah', 'Sejarah Singkat', 'Budaya Khas', 'Nama Dokumen PDF/DOC', 'Tautan File Materi'],
        payload.provinsi
      );
    }
    if (payload.lampiran) {
      syncAttachmentsWithDrive(ss, payload.lampiran);
    }
    if (payload.kuis) {
      writeTable(ss, 'Kuis',
        ['ID Kuis', 'ID Provinsi', 'Kategori', 'Pertanyaan', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Indeks Benar (0-3)', 'Penjelasan'],
        payload.kuis
      );
    }
    if (payload.leaderboard) {
      writeTable(ss, 'Skor_Leaderboard',
        ['Peringkat', 'Nama Siswa', 'NISN', 'Kelas', 'Skor Total', 'Waktu Pengerjaan (Detik)', 'Provinsi Dicapai', 'Tanggal Selesai'],
        payload.leaderboard
      );
    }
    if (payload.mingguan) {
      writeTable(ss, 'Laporan_Mingguan',
        ['Nama Siswa', 'NISN', 'Tanggal', 'Hari', 'Skor Harian', 'Provinsi Diselesaikan', 'Akurasi (%)'],
        payload.mingguan
      );
    }
    if (payload.obrolan) {
      writeTable(ss, 'Obrolan',
        ['ID Pesan', 'Pengirim', 'Peran', 'Provinsi Urutan', 'Isi Pesan', 'Waktu'],
        payload.obrolan
      );
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, syncedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ status: 'Si Bolang GAS Endpoint Ready' }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}
