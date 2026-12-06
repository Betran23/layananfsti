# Surat Layanan FSTI ITK (Puppeteer)

8 jenis surat, satu kop, satu generator.

| Jenis (`jenis`)       | Sumber PDF            | Catatan |
|-----------------------|-----------------------|---------|
| `rekomendasi`         | Surat_Rekomendasi     | judul bold + garis bawah |
| `aktif-studi`         | Surat_Aktif_Studi     | `bahasa`: `id`, `en`, atau `both` (2 halaman) |
| `permohonan-data-mk`  | Permohonan_Data_MK    | tabel mahasiswa + halaman lampiran (`lampiran: []`) |
| `permohonan-data-ta`  | Permohonan_Data_TA    | 1 mahasiswa |
| `pengantar-magang`    | Pengantar_Magang      | `peserta: []` -> tabel |
| `permohonan-magang`   | Permohonan_Magang     | 1 mahasiswa; jurusan otomatis dari `config.js` |
| `pengantar-kp`        | Template_Diterima_KP  | `peserta: []` -> tabel |
| `permohonan-kp`       | Permohonan_KP         | 1 mahasiswa = blok data, 2+ = tabel + `narahubung` |

## Pakai
    npm install
    node generate.js --semua                                  # semua jenis dari samples/ -> out/
    node generate.js rekomendasi samples/rekomendasi.json out/x.pdf
    node generate.js --html --semua                           # hanya HTML (cek cepat di browser)

Dari kode: `const { buatPdf } = require('./generate'); await buatPdf('rekomendasi', data, 'out/x.pdf');`

## Menyetel
- Identitas penandatangan & pemetaan prodi -> jurusan: `config.js`.
- Kop, font, garis, tabel, tanda tangan (dipakai semua surat): `templates/_base.css`.
- Jarak antar blok dan lebar isi per surat: blok `<style>` di tiap `templates/<jenis>.hbs`
  (`--w` = lebar isi, `margin-top` per blok dalam pt, `--lab` = lebar kolom label).
- Alamat boleh multi-baris: pakai `\n` di dalam string.
