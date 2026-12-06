import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { formatDateIndo } from '@/lib/request-mapper';
import { bacaPemohon, gagal, ipDari, panggilGas, pembatas, sudahDikonfigurasi } from '@/lib/tracking';

/**
 * Cek Status Permohonan.
 *
 * - Mahasiswa: dibaca dari database internal (letter_requests), sumber yang sama
 *   dengan panel admin dan formulir native. `id` boleh NIM atau nomor tiket.
 * - Dosen: tetap lewat proxy Apps Script (apps-script/tracking-api/Tracking.gs)
 *   karena data dosen tidak tersimpan di database aplikasi ini.
 */

export const maxDuration = 60;

// Mencegah tebak-tebakan NIM/NIP massal
const kebanyakan = pembatas(15, 10 * 60 * 1000);

type StatusKlien = 'waiting' | 'progress' | 'done' | 'rejected' | 'duplicate';

interface PermohonanKlien {
  layanan: string;
  jenis: string;
  tanggal: string;
  status: StatusKlien;
  statusAsli: string;
  keterangan?: string;
  hasil?: { label: string; isi: string }[];
  tautan?: string[];
}

const STATUS_MAHASISWA: Record<string, StatusKlien> = {
  diajukan: 'waiting',
  diverifikasi_tendik: 'progress',
  menunggu_pimpinan: 'progress',
  siap_diunduh: 'done',
  ditolak: 'rejected',
};

async function cariPermohonanMahasiswa(
  id: string
): Promise<{ ok: true; data: PermohonanKlien[] } | { ok: false; galat: string }> {
  const polaNim = /^\d{6,12}$/;

  // Nomor tiket (mis. FSTI-AKTIF-20261015-001) → cari NIM pemiliknya lebih dulu.
  let nim = id;
  if (!polaNim.test(id)) {
    const lewatTiket = await prisma.letterRequest.findUnique({
      where: { ticketNumber: id },
      include: { student: true },
    });
    if (!lewatTiket) {
      return { ok: false, galat: 'Permohonan tidak ditemukan. Periksa kembali NIM atau nomor tiket Anda.' };
    }
    nim = lewatTiket.student.nim;
  }

  const rows = await prisma.letterRequest.findMany({
    where: { student: { nim } },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { letterType: true, student: true },
  });

  if (rows.length === 0) {
    return { ok: false, galat: 'Belum ada permohonan untuk NIM ini.' };
  }

  const data = rows.map((row) => {
    const hasil: { label: string; isi: string }[] = [];
    if (row.letterNumber) hasil.push({ label: 'Nomor surat', isi: row.letterNumber });
    if (row.letterDate) hasil.push({ label: 'Tanggal surat', isi: formatDateIndo(row.letterDate) });

    // Surat resmi bisa diunduh (PDF/cetak) hanya setelah disahkan pimpinan.
    const tautan = row.status === 'siap_diunduh' ? [`/surat/${row.id}`] : undefined;

    return {
      layanan: row.letterType.name,
      jenis: row.student.degree,
      tanggal: row.createdAt.toISOString(),
      status: STATUS_MAHASISWA[row.status] ?? 'progress',
      statusAsli: row.statusLabel,
      keterangan: row.adminNotes ?? undefined,
      hasil: hasil.length > 0 ? hasil : undefined,
      tautan,
    };
  });

  return { ok: true, data };
}

export async function POST(req: NextRequest) {
  if (kebanyakan(ipDari(req))) return gagal(429, 'Terlalu banyak percobaan. Coba lagi dalam beberapa menit.');

  let body: { jenis?: string; id?: string };
  try {
    body = await req.json();
  } catch {
    return gagal(400, 'Permintaan tidak valid.');
  }

  const pemohon = bacaPemohon(body);
  if ('galat' in pemohon) return gagal(400, pemohon.galat);
  const { jenis, id } = pemohon;

  if (jenis === 'mahasiswa') {
    try {
      const hasil = await cariPermohonanMahasiswa(id);
      if (!hasil.ok) return gagal(404, hasil.galat, 'tidak-ditemukan');
      return NextResponse.json({ ok: true, data: hasil.data });
    } catch (error: unknown) {
      console.error('POST /api/tracking (mahasiswa) error:', error);
      return gagal(500, 'Gagal membaca data permohonan. Coba lagi sebentar lagi.');
    }
  }

  if (!sudahDikonfigurasi(jenis)) return gagal(503, 'Layanan cek status sedang disiapkan.', 'belum-dikonfigurasi');

  try {
    const data = await panggilGas(jenis, { aksi: 'cari', id });
    return NextResponse.json(data, { status: data.ok ? 200 : data.status || 200 });
  } catch {
    return gagal(502, 'Server pelacakan tidak merespons. Coba lagi sebentar lagi.');
  }
}
