import { prisma } from '@/lib/db';

/**
 * Penghitung kunjungan situs, disimpan di database (tabel daily_visits)
 * dengan tanggal zona WITA. Dipakai endpoint /api/kunjungan dan dashboard admin.
 * Satu kunjungan dihitung sekali per sesi browser (lihat PencatatKunjungan).
 */

// Tanggal menurut WITA (Balikpapan), format YYYY-MM-DD
const tanggal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());

export type Kunjungan = { total: number; bulanIni: number; hariIni: number };

/** Baca total, bulan berjalan, dan hari ini. */
export async function bacaKunjungan(): Promise<Kunjungan> {
  const hari = tanggal();
  const bulan = hari.slice(0, 7);

  const [total, bulanIni, hariIni] = await Promise.all([
    prisma.dailyVisit.aggregate({ _sum: { count: true } }),
    prisma.dailyVisit.aggregate({ _sum: { count: true }, where: { day: { startsWith: bulan } } }),
    prisma.dailyVisit.findUnique({ where: { day: hari } }),
  ]);

  return {
    total: total._sum.count ?? 0,
    bulanIni: bulanIni._sum.count ?? 0,
    hariIni: hariIni?.count ?? 0,
  };
}

/** Tambah satu kunjungan hari ini, lalu kembalikan angka terbaru. */
export async function catatKunjungan(): Promise<Kunjungan> {
  const day = tanggal();
  await prisma.dailyVisit.upsert({
    where: { day },
    update: { count: { increment: 1 } },
    create: { day, count: 1 },
  });
  return bacaKunjungan();
}

/** Database selalu tersedia; dipertahankan agar pemanggil lama tetap kompatibel. */
export const kunjunganDikonfigurasi = () => true;
