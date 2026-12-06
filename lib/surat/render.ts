import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';
import { prisma } from '@/lib/db';
import type { LetterRequest } from '@/lib/letter-service';
import { ttdDitampilkan } from '@/lib/letter-service';
import { JURUSAN_PRODI, formatTanggalIndo, formatPeriodeIndo, hitungDurasiBulan, formatRentangBulanIndo } from '@/lib/kp-utils';

/**
 * Mesin render surat resmi FSTI.
 *
 * Sumber tunggal: template Handlebars di lib/surat/templates — hasil pengukuran
 * PDF resmi (A4, Times New Roman 12pt, margin kiri 25,4 mm, kop presisi,
 * tanda tangan di x = 97,9 mm). Pratinjau di aplikasi dan unduhan PDF
 * memakai HTML/CSS yang sama persis, jadi tidak ada selisih tata letak.
 *
 * Data surat berasal dari permohonan (LetterRequest) + pengaturan pejabat.
 * Jenis yang tersedia: rekomendasi, aktif-studi, permohonan-kp, pengantar-kp.
 */

const TEMPLATE_DIR = path.join(process.cwd(), 'lib', 'surat', 'templates');

export type JenisSurat =
  | 'rekomendasi'
  | 'aktif-studi'
  | 'permohonan-kp'
  | 'pengantar-kp'
  | 'dokumen-akademik'
  | 'legalisasi-dokumen';

const KATA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'];

export interface DataPejabat {
  nama: string;
  nip: string;
  pangkat: string;
  jabatan: string;
  jabatanEn: string;
}

export const PEJABAT_WD1: DataPejabat = {
  nama: 'Irma Fitria, S.Si., M.Si.',
  nip: '199303232022032016',
  pangkat: 'Penata, III/c',
  jabatan: 'Wakil Dekan Bidang Akademik dan Kemahasiswaan',
  jabatanEn: 'Vice Dean for Academic and Student Affairs',
};

export const PEJABAT_DEKAN: DataPejabat = {
  nama: 'Adi Mahmud Jaya Marindra, S.T., M.Eng., Ph.D.',
  nip: '198506152014041001',
  pangkat: 'Pembina, IV/a',
  jabatan: 'Dekan Fakultas Sains dan Teknologi Informasi',
  jabatanEn: 'Dean of the Faculty of Science and Information Technology',
};

const baca = (nama: string) => fs.readFileSync(path.join(TEMPLATE_DIR, nama), 'utf8');

/**
 * Mesin Handlebars baru untuk setiap render.
 *
 * Template sengaja dibaca ulang tiap kali, bukan di-cache: berkas `.hbs` dan
 * `_base.css` sering disunting saat mengatur tata letak surat, dan cache modul
 * akan membuat perubahan tidak terlihat sampai server di-restart.
 * Biayanya beberapa milidetik, jauh di bawah biaya render/PDF.
 */
function mesin() {
  const hb = Handlebars.create();
  hb.registerPartial('kop-id', baca('_kop-id.hbs'));
  hb.registerPartial('kop-en', baca('_kop-en.hbs'));
  hb.registerPartial('row', baca('_row.hbs'));
  hb.registerPartial('ttd', baca('_ttd.hbs'));
  hb.registerHelper('inc', (i: number) => i + 1);
  hb.registerHelper('br', (s: string) => new hb.SafeString(hb.escapeExpression(s ?? '').replace(/\n/g, '<br>')));
  hb.registerHelper('concat', (...a: unknown[]) => a.slice(0, -1).join(''));
  return hb;
}

function durasiBulanTeks(mulai?: string, selesai?: string): string {
  if (!mulai || !selesai) return '2 (dua)';
  const a = new Date(`${mulai}T00:00:00`);
  const b = new Date(`${selesai}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return '2 (dua)';
  const n = Math.max(1, hitungDurasiBulan(a, b));
  return `${n} (${KATA[n] ?? n})`;
}

/** "1 (satu)" — jumlah peserta untuk kalimat template. */
const jumlahTeks = (n: number) => `${n} (${KATA[n] ?? n})`;

/** Prodi → nama jurusan resmi (sesuai config referensi). */
function jurusanProdi(prodi: string): string {
  for (const [jurusan, daftar] of Object.entries(JURUSAN_PRODI)) {
    if (daftar.includes(prodi)) return jurusan;
  }
  return 'Teknik Elektro, Informatika, dan Bisnis';
}

/** Nama jurusan dengan singkatan, sesuai gaya template asli. */
const jurusanLengkap = (prodi: string) => {
  const nama = jurusanProdi(prodi);
  return nama === 'Sains dan Analitika Data'
    ? 'Sains dan Analitika Data'
    : 'Teknik Elektro, Informatika, dan Bisnis (JTEIB)';
};

interface KonteksLogo {
  logo: string;
  baseCss: string;
  pejabat: DataPejabat;
}

function konteksDasar(pejabat: DataPejabat): KonteksLogo {
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(TEMPLATE_DIR, '..', 'assets', 'logo-itk.png')).toString('base64');
  return { logo, baseCss: baca('_base.css'), pejabat };
}

/** Peta permohonan → data template `aktif-studi`. */
function dataAktifStudi(request: LetterRequest, tanggal: string, pejabat: DataPejabat) {
  const akt = request.aktifStudiData;
  const prodi = request.studyProgram;
  return {
    bahasa: 'id',
    nomor: request.letterNumber || '-',
    tanggal,
    semesterBerjalan: request.semester,
    tahunAkademik: request.academicYear,
    peserta: {
      nama: request.fullName,
      nim: request.nim,
      prodi,
      jurusan: akt?.jurusan || jurusanLengkap(prodi),
      angkatan: akt?.angkatan || '-',
      semester: request.semester,
    },
    kebutuhan: akt?.keperluan || request.purpose,
    showId: true,
    showEn: false,
    ...konteksDasar(pejabat),
  };
}

/** Peta permohonan → data template `rekomendasi`. */
function dataRekomendasi(request: LetterRequest, tanggal: string, pejabat: DataPejabat) {
  const prodi = request.studyProgram;
  const rek = request.rekomendasiData;
  return {
    nomor: request.letterNumber || '-',
    tanggal,
    peserta: {
      nama: request.fullName,
      nim: request.nim,
      ipk: rek?.ipk || '-',
      prodi,
      jurusan: jurusanLengkap(prodi),
    },
    kebutuhan: request.purpose,
    mitraPenyelenggara: rek?.mitraPenyelenggara || '-',
    periode: rek?.periode || '-',
    ...konteksDasar(pejabat),
  };
}

/** Peta permohonan → data template `permohonan-kp` (fase sebelum diterima). */
function dataPermohonanKp(request: LetterRequest, tanggal: string, pejabat: DataPejabat) {
  const kp = request.kpData;
  const prodi = request.studyProgram;
  const jurusan = jurusanLengkap(prodi);
  const peserta = [
    {
      nama: request.fullName,
      nim: request.nim,
      prodi,
      jurusan,
      hp: request.whatsapp,
      email: request.email,
    },
  ];
  if (kp?.pemohon2Nama && kp?.pemohon2Nim) {
    peserta.push({
      nama: kp.pemohon2Nama,
      nim: kp.pemohon2Nim,
      prodi,
      jurusan,
      hp: '',
      email: '',
    });
  }
  return {
    nomor: request.letterNumber || '-',
    tanggal,
    // Template punya dua varian: blok data untuk 1 mahasiswa, tabel + narahubung
    // untuk 2 mahasiswa atau lebih. Semua variabel di bawah ini wajib ada;
    // tanpa `p1`/`multi`/`jumlahTeks` isian peserta tercetak kosong.
    lampiran: '-',
    mitra: kp?.mitraNama || '-',
    alamat: kp?.mitraAlamat || '-',
    mitraKP: kp?.mitraNama || '-',
    p1: peserta[0],
    multi: peserta.length > 1,
    peserta,
    jumlahTeks: jumlahTeks(peserta.length),
    jurusanSurat: jurusan,
    totalBulan: kp?.periodeMulai && kp?.periodeSelesai
      ? durasiBulanTeks(kp.periodeMulai, kp.periodeSelesai)
      : `${kp?.durasiBulan ?? 2} (dua)`,
    tanggalPelaksanaan: formatPeriodeIndo(kp?.periodeMulai, kp?.periodeSelesai),
    tenggat: kp?.tenggatBalasan ? formatTanggalIndo(kp.tenggatBalasan) : '-',
    narahubung: {
      nama: request.fullName,
      hp: request.whatsapp,
      email: request.email,
    },
    ...konteksDasar(pejabat),
  };
}

/** Peta permohonan → data template `pengantar-kp` (fase setelah diterima). */
function dataPengantarKp(request: LetterRequest, tanggal: string, pejabat: DataPejabat) {
  const kp = request.kpDataAccepted;
  const prodi = request.studyProgram;
  const peserta = [
    {
      nama: request.fullName,
      nim: request.nim,
      prodi,
      jurusan: jurusanLengkap(prodi),
    },
  ];
  if (kp?.pemohon2Nama && kp?.pemohon2Nim) {
    peserta.push({
      nama: kp.pemohon2Nama,
      nim: kp.pemohon2Nim,
      prodi,
      jurusan: jurusanLengkap(prodi),
    });
  }
  return {
    nomor: request.letterNumber || '-',
    tanggal,
    mitra: kp?.mitraNama || '-',
    alamat: kp?.mitraAlamat || '-',
    balasan: {
      nomor: kp?.suratBalasanNomor || '-',
      tanggal: kp?.suratBalasanTanggal ? formatTanggalIndo(kp.suratBalasanTanggal) : '-',
    },
    peserta,
    jumlahTeks: jumlahTeks(peserta.length),
    mitraKP: kp?.mitraNama || '-',
    totalBulan: kp?.periodeMulai && kp?.periodeSelesai
      ? durasiBulanTeks(kp.periodeMulai, kp.periodeSelesai)
      : `${kp?.durasiBulan ?? 2} (dua)`,
    periode: formatPeriodeIndo(kp?.periodeMulai, kp?.periodeSelesai) !== '-'
      ? formatRentangBulanIndo(kp!.periodeMulai, kp!.periodeSelesai)
      : '-',
    ...konteksDasar(pejabat),
  };
}

/** Teks format luaran sesuai pilihan formulir. */
const formatLuaranTeks = (format?: string) =>
  format === 'cetak_hardcopy'
    ? 'Cetak dengan cap basah (Tata Usaha FSTI)'
    : 'Digital PDF (tanda tangan elektronik)';

/** Data bersama surat permohonan dokumen akademik & legalisasi. */
function dataDokumenAkademik(request: LetterRequest, tanggal: string, pejabat: DataPejabat) {
  const prodi = request.studyProgram;
  return {
    nomor: request.letterNumber || '-',
    tanggal,
    peserta: {
      nama: request.fullName,
      nim: request.nim,
      prodi,
      jurusan: jurusanLengkap(prodi),
      semester: request.semester,
      tahunAkademik: request.academicYear,
    },
    // Formulir mengirim pilihan berkas di `academicDocTypes` untuk kedua layanan.
    dokumen: request.academicDocTypes?.length
      ? request.academicDocTypes
      : ['(belum ada dokumen yang dipilih)'],
    cakupan: request.targetSemester || '-',
    formatLuaran: formatLuaranTeks(request.outputFormat),
    salinan: `${request.copiesCount ?? 1} salinan`,
    kebutuhan: request.purpose,
    ...konteksDasar(pejabat),
  };
}

/** Template + pejabat per jenis surat. */
const PETA_SURAT: Record<JenisSurat, { template: string; pejabat: DataPejabat }> = {
  rekomendasi: { template: 'rekomendasi.hbs', pejabat: PEJABAT_DEKAN },
  'aktif-studi': { template: 'aktif-studi.hbs', pejabat: PEJABAT_WD1 },
  'permohonan-kp': { template: 'permohonan-kp.hbs', pejabat: PEJABAT_WD1 },
  'pengantar-kp': { template: 'pengantar-kp.hbs', pejabat: PEJABAT_WD1 },
  'dokumen-akademik': { template: 'dokumen-akademik.hbs', pejabat: PEJABAT_WD1 },
  'legalisasi-dokumen': { template: 'legalisasi-dokumen.hbs', pejabat: PEJABAT_WD1 },
};

/** Jenis surat berdasarkan tipe permohonan. */
export function jenisSuratDari(serviceType: string): JenisSurat | null {
  switch (serviceType) {
    case 'surat-aktif-studi':
      return 'aktif-studi';
    case 'surat-pengantar-kp':
      return 'permohonan-kp';
    case 'kp-setelah-diterima':
      return 'pengantar-kp';
    case 'surat-rekomendasi':
      return 'rekomendasi';
    case 'dokumen-akademik':
      return 'dokumen-akademik';
    case 'legalisasi-dokumen':
      return 'legalisasi-dokumen';
    default:
      return null;
  }
}

/** Tanggal surat siap tampil; fallback ke hari ini. */
function tanggalSurat(request: LetterRequest): string {
  if (request.letterDate) return request.letterDate;
  return formatTanggalIndo(new Date().toISOString().slice(0, 10));
}

export interface TandaTanganRender {
  dataUrl: string;
  widthPercent: number;
  offsetXPercent: number;
  offsetYPercent: number;
}

/**
 * Ambil tanda tangan aktif milik penanda tangan surat ini.
 * Dicocokkan lewat NIP, sehingga unggahan Dekan tidak menempel pada
 * surat yang ditandatangani WD1 (dan sebaliknya).
 */
async function tandaTanganUntuk(pejabat: DataPejabat): Promise<TandaTanganRender | null> {
  const sig = await prisma.signature.findFirst({
    where: { isActive: true, signerNip: pejabat.nip },
    orderBy: { uploadedAt: 'desc' },
  });
  if (!sig?.dataUrl) return null;
  return {
    dataUrl: sig.dataUrl,
    widthPercent: sig.widthPercent,
    offsetXPercent: sig.offsetXPercent,
    offsetYPercent: sig.offsetYPercent,
  };
}

/**
 * Pejabat yang benar-benar menandatangani surat.
 * Prioritas: penanda tangan tercatat di permohonan (signedBy/signedNip/signedPosition),
 * karena pimpinan bisa saja mengesahkan surat yang default-nya milik pejabat lain.
 * Bila belum ada (draft), pakai default template.
 */
/** Pejabat yang dikenal sistem, dicari lewat NIP. */
const PEJABAT_DIKENAL: DataPejabat[] = [PEJABAT_DEKAN, PEJABAT_WD1];

function pejabatEfektif(request: LetterRequest, bawaan: DataPejabat): DataPejabat {
  if (!request.signedBy || !request.signedNip) return bawaan;

  // Cocokkan NIP ke pejabat yang dikenal supaya pangkat/golongan dan jabatan
  // bahasa Inggris tetap terisi walau penanda tangan berbeda dari default
  // template (mis. Dekan mengesahkan surat yang biasanya ditandatangani WD1).
  const dikenal = PEJABAT_DIKENAL.find((p) => p.nip === request.signedNip);
  if (dikenal) {
    return {
      ...dikenal,
      nama: request.signedBy,
      jabatan: request.signedPosition || dikenal.jabatan,
    };
  }

  return {
    nama: request.signedBy,
    nip: request.signedNip,
    pangkat: '-',
    jabatan: request.signedPosition || bawaan.jabatan,
    jabatanEn: bawaan.jabatanEn,
  };
}

/**
 * Render HTML lengkap surat (dipakai pratinjau dan generator PDF).
 * Mengembalikan null bila jenis surat tidak punya template presisi.
 *
 * `pejabat` ikut dikembalikan karena pratinjau perlu tahu SIAPA yang
 * menandatangani surat ini — bukan menebak dari `signedNip`, yang masih kosong
 * pada surat yang belum disahkan. Tanpa ini, penyimpanan posisi TTD bisa
 * menulis ke tanda tangan pejabat yang salah.
 */
export async function renderSuratHtml(
  request: LetterRequest
): Promise<{ html: string; jenis: JenisSurat; pejabat: { nama: string; nip: string } } | null> {
  const jenis = jenisSuratDari(request.serviceType);
  if (!jenis) return null;

  const { template, pejabat: pejabatBawaan } = PETA_SURAT[jenis];
  const pejabat = pejabatEfektif(request, pejabatBawaan);
  const tanggal = tanggalSurat(request);
  // Draft (tahap tendik) sengaja tanpa tanda tangan; baru ditempel saat
  // permohonan sampai ke pimpinan dan disahkan.
  const signature = ttdDitampilkan(request.status) ? await tandaTanganUntuk(pejabat) : null;

  let data: Record<string, unknown>;
  switch (jenis) {
    case 'aktif-studi':
      data = { ...dataAktifStudi(request, tanggal, pejabat), signature };
      break;
    case 'rekomendasi':
      data = { ...dataRekomendasi(request, tanggal, pejabat), signature };
      break;
    case 'permohonan-kp':
      data = { ...dataPermohonanKp(request, tanggal, pejabat), signature };
      break;
    case 'pengantar-kp':
      data = { ...dataPengantarKp(request, tanggal, pejabat), signature };
      break;
    case 'dokumen-akademik':
    case 'legalisasi-dokumen':
      data = { ...dataDokumenAkademik(request, tanggal, pejabat), signature };
      break;
  }

  const html = mesin().compile(baca(template))(data);
  return { html, jenis, pejabat: { nama: pejabat.nama, nip: pejabat.nip } };
}
