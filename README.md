# Portal Layanan Administrasi FSTI

Aplikasi web komprehensif untuk Fakultas Sains dan Teknologi Informasi (FSTI) di Institut Teknologi Kalimantan (ITK). Portal ini mengelola layanan administrasi, pelacakan dokumen, dan informasi fakultas.

![Portal FSTI](https://github.com/yourusername/layanan-fsti/raw/main/public/images/logofsti.png)

## Daftar Isi

- [Fitur](#fitur)
- [Teknologi yang Digunakan](#teknologi-yang-digunakan)
- [Struktur Proyek](#struktur-proyek)
- [Instalasi](#instalasi)
- [Konfigurasi](#konfigurasi)
- [Pengembangan](#pengembangan)
- [Internasionalisasi](#internasionalisasi)
- [Deployment](#deployment)
- [Kontribusi](#kontribusi)

## Fitur

- **Portal Layanan Administrasi**: Daftar komprehensif layanan yang tersedia untuk mahasiswa dan dosen
- **Sistem Pelacakan Dokumen**: Pelacakan real-time dokumen administrasi untuk mahasiswa dan dosen
- **Desain Responsif**: Antarmuka yang sepenuhnya responsif, berfungsi di desktop, tablet, dan perangkat seluler
- **Dukungan Dwibahasa**: Dukungan penuh untuk bahasa Indonesia dan Inggris
- **UI Modern**: Antarmuka yang bersih dan mudah diakses dengan animasi dan umpan balik visual
- **Dioptimalkan untuk SEO**: Dibangun dengan mempertimbangkan optimasi mesin pencari

## Teknologi yang Digunakan

- **Framework**: [Next.js 15+](https://nextjs.org/)
- **Bahasa**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [TailwindCSS](https://tailwindcss.com/)
- **Komponen UI**: Komponen kustom dengan [Framer Motion](https://www.framer.com/motion/) untuk animasi
- **Ikon**: [Lucide React](https://lucide.dev/docs/lucide-react) untuk ikon SVG
- **Efek Background**: [react-tsparticles](https://github.com/matteobruni/tsparticles)
- **Library Animasi**: [AOS](https://michalsnik.github.io/aos/) untuk animasi scroll

## Struktur Proyek

```
layanan-fsti/
├── app/                         # Direktori app Next.js (App Router)
│   ├── api/                     # Rute API
│   │   └── survey-proxy/        # Proxy CORS untuk Google Apps Script Survey
│   ├── layanan-administrasi/    # Halaman layanan administrasi
│   ├── peraturan-kebijakan/     # Halaman peraturan dan kebijakan
│   ├── tracking/                # Halaman pelacakan dokumen
│   │   ├── dosen/               # Pelacakan dokumen dosen
│   │   └── mahasiswa/           # Pelacakan dokumen mahasiswa
│   ├── globals.css              # Stylesheet CSS global
│   ├── animation.css            # Stylesheet animasi
│   ├── layout.tsx               # Komponen layout utama
│   └── page.tsx                 # Halaman beranda
├── components/                  # Komponen React
│   ├── layout/                  # Komponen layout (Navbar, Footer,dll)
│   ├── ui/                      # Komponen UI (Button, ServiceCard, dll)
│   ├── utils/                   # Komponen utilitas
│   ├── ClientWrapper.tsx        # Komponen wrapper sisi klien
│   └── HomePage.tsx             # Komponen halaman beranda
├── lib/                         # Fungsi dan hook utilitas
│   ├── i18n/                    # Internasionalisasi
│   │   ├── LanguageContext.tsx  # Provider konteks bahasa
│   │   └── translations.ts      # String terjemahan
│   └── ref-utils.ts             # Fungsi utilitas ref
├── public/                      # Aset statis
│   ├── images/                  # Gambar
│   └── ...                      # File statis lainnya
├── .gitignore                   # File Git ignore
├── next.config.ts               # Konfigurasi Next.js
├── package.json                 # Dependensi proyek
├── postcss.config.js            # Konfigurasi PostCSS
├── tailwind.config.js           # Konfigurasi TailwindCSS
└── tsconfig.json                # Konfigurasi TypeScript
```

## Instalasi

### Prasyarat

- Node.js 18.x atau lebih tinggi
- npm 9.x atau lebih tinggi

### Langkah-langkah

1. Clone repositori:
   ```bash
   git clone https://github.com/yourusername/layanan-fsti.git
   cd layanan-fsti
   ```

2. Install dependensi:
   ```bash
   npm install
   ```

3. Buat file `.env` di direktori root:
   ```
   DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/fsti_layanan"
   SESSION_SECRET=string-acak-minimal-32-karakter
   ```
   Lihat `.env.example` untuk variabel tracking tambahan.

4. Siapkan database panel admin:
   ```bash
   # buat database (sekali saja)
   createdb fsti_layanan
   npx prisma migrate deploy
   npx prisma db seed
   ```

### Panel Admin

- `/admin` — login tendik/pimpinan, antrean verifikasi & pengesahan surat, pratinjau surat, kelola tanda tangan.
- `/admin/dashboard` — statistik layanan: tren permohonan per bulan/tahun, peringkat layanan, komposisi program studi.

Akun demo hasil seed (password `demo1234`):

| Email | Peran |
|---|---|
| `desy.tendik@fsti.itk.ac.id` | Tendik (L1) |
| `dekan@fsti.itk.ac.id` | Pimpinan (L2) |

Tombol "Reset Data Demo" di panel mengembalikan 6 permohonan contoh.

Login cepat: layar login punya dua tombol akun demo (Tendik / Dekan) tanpa mengetik password. Saat sudah masuk, switch "Tendik | Dekan" di header langsung berganti peran di halaman yang sama.

Notifikasi persetujuan: ikon lonceng di header menampilkan jumlah aktivitas baru. Pimpinan diberi tahu saat tendik memverifikasi dan meneruskan permohonan; tendik diberi tahu saat pimpinan mengesahkan surat. Klik notifikasi membuka panel dengan pencarian nomor tiket terisi otomatis.

## Konfigurasi

### Template Surat Resmi

Surat resmi memakai template HTML/CSS presisi di `lib/surat/templates` (A4, Times New Roman 12pt, margin kiri 25,4 mm, kop dan tanda tangan sesuai ukuran PDF acuan di `public/surat-layanan`). Pratinjau dan PDF memakai HTML yang sama, jadi hasil unduhan identik dengan tampilan.

- Jenis yang punya template presisi (semua layanan): Surat Rekomendasi, Surat Keterangan Aktif Studi, Permohonan KP, Pengantar KP, Permohonan Dokumen Akademik, Permohonan Legalisasi Dokumen.
- Variabel template (`{{...}}`) dan data yang dikirim `lib/surat/render.ts` harus cocok; kalau nama variabel berbeda, isian tercetak kosong tanpa error. Periksa dengan `grep -o '{{[^}]*}}' lib/surat/templates/<jenis>.hbs` lalu bandingkan dengan fungsi `data<Jenis>()`.
- Pratinjau admin: `GET /api/surat-html/[id]` (semua status untuk admin, `siap_diunduh` untuk publik).
- Unduh PDF: `POST /api/surat-pdf/[id]` (Puppeteer, ukuran & margin dari CSS template).
- Isi surat dipetakan dari permohonan di `lib/surat/render.ts`; pejabat WD1/Dekan ditetapkan di sana.
- Formulir Surat Rekomendasi meminta IPK, penyelenggara, dan tanggal mulai pendaftaran (disimpan di `extraData` sebagai `ipk`, `mitraPenyelenggara`, `periode`); tanpa itu ketiganya tercetak `-`.

### Tanda Tangan Pejabat

Setiap pejabat penanda tangan punya tanda tangannya sendiri (Dekan dan WD1 terpisah); saat mengesahkan surat, sistem memakai TTD milik NIP penanda tangan surat tersebut.

Pimpinan mengunggah PNG lewat **Kelola Tanda Tangan** di header, atau langsung dari pratinjau: bila surat belum punya TTD, toolbar menampilkan **Unggah TTD** dan modal otomatis menargetkan pejabat yang tercetak di surat.

Tanda tangan **tidak ditempel selama surat masih di tahap tendik** (`diajukan`, `diverifikasi_tendik`); surat pada tahap itu masih draft. TTD baru muncul saat permohonan sampai ke pimpinan (`menunggu_pimpinan`) dan tetap ada setelah disahkan (`siap_diunduh`). Aturannya satu tempat: `ttdDitampilkan()` di `lib/letter-service.ts`, dipakai `lib/surat/render.ts` dan pratinjau.

Ukuran dan posisi diatur **langsung di pratinjau dokumen**:

1. Buka permohonan → **Detail & Draft**.
2. Klik **Atur TTD** di toolbar pratinjau.
3. Geser tanda tangan untuk memindahkan; tarik kotak ungu di sudut kanan bawah untuk mengubah ukuran.
4. Klik **Simpan Posisi**.

Nilai disimpan pada tanda tangan aktif pejabat itu (`signatures.width_percent`, `offset_x_percent`, `offset_y_percent`) lewat `PATCH /api/signatures`:

| Kolom | Arti |
|---|---|
| `widthPercent` | Lebar gambar relatif lebar area tanda tangan surat |
| `offsetXPercent` | Geser titik tengah, relatif lebar area (positif = kanan) |
| `offsetYPercent` | Geser dari garis bawah area, relatif tinggi area (positif = turun) |

Tinggi gambar selalu mengikuti rasio asli, jadi tanda tangan tidak gepeng. Karena semua acuan memakai ukuran area, mengubah ukuran tidak menggeser posisi. Fungsi baca/tulis nilai ini ada di `lib/ttd-layout.ts` dan dipakai template `_ttd.hbs` serta editor pratinjau.

API `GET/PUT/PATCH/DELETE /api/signatures` menerima `nip` untuk memilih pejabat; tanpa `nip` dipakai NIP user yang login. Mengunggah TTD WD1 tidak menonaktifkan TTD Dekan.

`PATCH` **wajib** menyertakan `nip` (tanpa fallback ke NIP sesi) — itulah penanda tangan yang tercetak di surat, dan bisa berbeda dari akun yang sedang login. NIP ini dikirim server lewat `GET /api/surat-html/[id]` (`pejabat.nip`), bukan ditebak dari `signedNip` yang masih kosong pada surat belum disahkan.

### Integrasi Google Sheets

Halaman pelacakan menampilkan spreadsheet Google Sheets secara langsung (embed read-only) melalui komponen `components/tracking/SpreadsheetTrackingPage.tsx`. Spreadsheet harus dibagikan "Siapa saja yang memiliki link: Viewer". ID spreadsheet diatur di:
- `app/tracking/dosen/page.tsx`
- `app/tracking/mahasiswa/page.tsx`

### Dashboard Rekap (Apps Script)

Kode dashboard rekap yang dipasang di masing-masing spreadsheet (Extensions > Apps Script) ada di:
- `apps-script/tracking-mahasiswa/` (`Dashboard.gs` + `Dashboard.html`)
- `apps-script/tracking-dosen/` (`Dashboard.gs` + `Dashboard.html`)

Dashboard hanya membaca data dan dibuka lewat menu "Dashboard" di spreadsheet dengan password.

## Pengembangan

Jalankan server pengembangan:

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) dengan browser Anda untuk melihat hasilnya.

### Build untuk Produksi

```bash
npm run build
```

### Menjalankan Server Produksi

```bash
npm run start
```

### Menjalankan Tanpa Docker (manual)

Cara ini yang dipakai sehari-hari di Windows: PostgreSQL terpasang di host, aplikasi jalan lewat Node.

1. Pastikan service PostgreSQL hidup (sekali per boot, biasanya sudah otomatis):
   ```bash
   # PowerShell sebagai admin, hanya kalau service belum jalan
   Start-Service postgresql-x64-17
   ```
   Cek dengan `Get-Service *postgres*` → status harus `Running`.

2. Pastikan `.env` di root proyek berisi dua variabel ini:
   ```
   DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/fsti_layanan"
   SESSION_SECRET=string-acak-minimal-32-karakter
   ```

3. Pasang dependensi (sekali saja, atau setelah `package.json` berubah):
   ```bash
   npm install
   ```

4. Siapkan database (sekali saja, atau setelah ada migrasi baru):
   ```bash
   npx prisma migrate deploy
   npx prisma db seed        # opsional: isi 6 permohonan + akun demo
   ```

5. Jalankan aplikasi:
   ```bash
   npm run dev               # pengembangan, hot reload
   # atau
   npm run build && npm run start   # produksi, lebih cepat & stabil
   ```

6. Buka http://localhost:3000

Menghentikan: `Ctrl+C` di terminal tempat perintah dijalankan. Kalau port 3000 masih dipakai proses lama:

```bash
# PowerShell
Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

## Docker

Cukup satu perintah untuk menjalankan seluruh sistem (aplikasi + PostgreSQL), tanpa `npm run dev`:

```bash
docker compose up -d --build
```

Buka http://localhost:3000. Container otomatis menjalankan migrasi Prisma dan seed akun demo setiap start (idempoten).

```bash
docker compose logs -f app   # lihat log
docker compose down          # hentikan (data DB & uploads tetap)
docker compose down -v       # reset total termasuk database
```

Catatan ukuran image (dioptimalkan):
- Next.js memakai `output: 'standalone'` sehingga hanya dependensi yang terpakai ikut ke image.
- Puppeteer memakai `chrome-headless-shell` saja (bukan Chrome penuh) untuk fitur PDF surat.
- Akun demo dibuat lewat migrasi SQL, jadi `tsx`/`@prisma/client` CLI tidak ikut ke image.
- Biner Prisma untuk platform lain dan engine duplikat dipangkas di tahap build.
- Ukuran image saat ini sekitar 1,7 GB; sekitar 300 MB di antaranya aset publik (PDF SOP, video panduan, foto).
- `SESSION_SECRET` dibaca dari `.env`; `DATABASE_URL` di container otomatis menunjuk service `db`.

### Memakai PostgreSQL lokal, bukan container db

`docker-compose.yml` menjalankan PostgreSQL 16 sendiri di container (data terpisah dari database lokalmu). Kalau ingin container memakai database lokal yang sudah berisi data (`fsti_layanan`):

```bash
docker compose -f docker-compose.local-db.yml up -d --build
```

File itu mengarahkan `DATABASE_URL` ke `host.docker.internal:5432` dengan user/password dari `POSTGRES_PASSWORD` di `.env` (wajib diisi; tidak ada default agar password tidak ikut ke repo). Migrasi yang belum ada tetap dijalankan otomatis, data lama tidak tersentuh.

## Internasionalisasi

Aplikasi ini mendukung bahasa Indonesia dan Inggris:

- Provider konteks bahasa: `lib/i18n/LanguageContext.tsx`
- Terjemahan: `lib/i18n/translations.ts`
- Komponen toggle bahasa: `components/ui/LanguageToggle.tsx`

Untuk menambahkan bahasa baru:

1. Tambahkan kode bahasa ke tipe `Language` di `LanguageContext.tsx`
2. Tambahkan terjemahan ke objek `translations` di `translations.ts`

## Deployment

Aplikasi Next.js ini dapat di-deploy ke berbagai platform:

### Vercel (Direkomendasikan)

Cara termudah untuk men-deploy aplikasi ini adalah menggunakan [Platform Vercel](https://vercel.com/new).

1. Push kode Anda ke repositori GitHub
2. Impor proyek ke Vercel
3. Atur variabel lingkungan yang diperlukan
4. Deploy

### Self-hosted

Untuk deployment self-hosted:

1. Build aplikasi:
   ```bash
   npm run build
   ```

2. Jalankan server produksi:
   ```bash
   npm run start
   ```

## Kontribusi

1. Fork repositori
2. Buat branch fitur (`git checkout -b fitur/fitur-luar-biasa`)
3. Commit perubahan Anda (`git commit -m 'Menambahkan fitur luar biasa'`)
4. Push ke branch (`git push origin fitur/fitur-luar-biasa`)
5. Buka Pull Request

## Lisensi

Proyek ini dilisensikan di bawah Lisensi MIT - lihat file LICENSE untuk detailnya.

---

Dikembangkan untuk Fakultas Sains dan Teknologi Informasi - Institut Teknologi Kalimantan (ITK)