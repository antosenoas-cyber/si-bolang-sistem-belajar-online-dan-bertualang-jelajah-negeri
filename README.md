# Si Bolang (Si Bocah Petualang Jelajah Negeri)

Aplikasi game edukasi budaya Nusantara interaktif berbasis web (ponsel, tablet, dan desktop) untuk menjelajahi **38 Provinsi Indonesia dari Sabang sampai Merauke** secara real-time multiplayer.

## Fitur Utama

### Panel Siswa / Pemain
- **Login Siswa**: Masuk menggunakan Nama Lengkap dan NISN yang didaftarkan oleh Guru.
- **Peta Interaktif NKRI (38 Provinsi)**: Dilengkapi jalur penerbangan (*flight path*) & partikel perjalanan animasi, avatar siswa otomatis dari foto profil, dan posisi teman kelas secara *real-time* (WebSocket).
- **Paspor Nusantara & Lencana Pulau**: Raih 7 Lencana Pulau saat menuntaskan seluruh provinsi di suatu pulau sambil mengoleksi gambar budaya dan oleh-oleh khas daerah.
- **Materi Budaya & Dokumen Terintegrasi**: Profil lengkap 38 provinsi serta penayang langsung berkas **PDF (multi-halaman) / DOC / DOCX / Gambar** di halaman gameboard siswa.
- **Kuis 5 Kategori, XP Proporsional & Efek Suara**: Kuis tiap provinsi tanpa pengulangan, XP disesuaikan dengan jumlah jawaban benar, bonus sempurna & kecepatan, musik latar (*backsound*) dan efek suara interaktif Web Audio API, serta tetap melanjutkan perjalanan ke provinsi berikutnya dan terekap otomatis ke Leaderboard.
- **Lomba Real-Time, Notifikasi Obrolan & Sertifikat A4**: Papan peringkat balap langsung, notifikasi obrolan masuk otomatis, dan Sertifikat A4 Si Bolang (cetak & unduh PNG).

### Panel Guru / Admin
- **Dashboard, Leaderboard & Grafik Mingguan**: Pantau peringkat skor XP, akurasi soal terjawab, waktu pengerjaan, grafik kemajuan belajar mingguan siswa, dan pratinjau/unduh Sertifikat A4.
- **Database Siswa & Akun Guru (CRUD)**: Kelola data siswa (beserta foto avatar) dan tambah/edit/hapus akun Guru/Admin.
- **Editor Profil 38 Provinsi, Kuis & Kontrol Kunci Akses**: Buka bebas, atur mode urut peta, atau kunci/tutup akses provinsi secara satuan maupun massal, unggah gambar & dokumen materi PDF/DOC/DOCX, serta kelola bank soal kuis.
- **Pantau Obrolan Real-Time**: Moderasi obrolan siswa, notifikasi pesan masuk otomatis, dan kirim pengumuman guru secara langsung.
- **Integrasi Google Sheets (GAS) Otomatis**: Generator kode Google Apps Script (7 tab otomatis termasuk `Lampiran_Materi` untuk pengarsipan PDF ke Google Drive) dan sinkronisasi otomatis saat aplikasi ditutup.

## Menjalankan Secara Lokal

1. **Instal dependensi**:
   ```bash
   npm install
   ```

2. **Siapkan variabel lingkungan** (opsional):
   Salin `.env.example` menjadi `.env` dan sesuaikan nilai yang diperlukan (`TEACHER_PASSWORD`, `APP_URL`, `SESSION_SECRET`).

3. **Jalankan mode pengembangan**:
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

4. **Build & jalankan mode produksi**:
   ```bash
   npm run build
   npm start
   ```
