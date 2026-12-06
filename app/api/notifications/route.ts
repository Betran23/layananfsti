import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getAdminSession } from '@/lib/auth';

/**
 * GET /api/notifications
 * Notifikasi aktivitas persetujuan untuk panel admin, diturunkan dari
 * letter_status_histories (tidak perlu tabel baru).
 *
 * - Pimpinan: permohonan yang baru diverifikasi tendik (menunggu pengesahan).
 * - Tendik: permohonan yang sudah disahkan pimpinan (siap diunduh) atau dikembalikan.
 *
 * Klien menyimpan waktu "sudah dilihat" per peran di localStorage dan
 * menghitung berapa notifikasi baru sejak saat itu.
 */

interface NotifItem {
  id: string;
  requestId: string;
  ticketNumber: string;
  serviceName: string;
  message: string;
  createdAt: string;
  actor: string | null;
}

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
    }

    const targetStatus = session.role === 'pimpinan' ? 'menunggu_pimpinan' : 'siap_diunduh';

    const rows = await prisma.letterStatusHistory.findMany({
      where: {
        toStatus: targetStatus,
        // Abaikan aksi yang dilakukan peran ini sendiri: notifikasi untuk
        // pihak lain yang memproses, bukan konfirmasi aksi sendiri.
        actor: { role: session.role === 'pimpinan' ? 'tendik' : 'pimpinan' },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        actor: true,
        request: { include: { letterType: true } },
      },
    });

    const items: NotifItem[] = rows.map((row) => ({
      id: row.id,
      requestId: row.requestId,
      ticketNumber: row.request.ticketNumber,
      serviceName: row.request.letterType.name,
      message:
        row.toStatus === 'menunggu_pimpinan'
          ? 'Tendik memverifikasi dan meneruskan untuk pengesahan'
          : 'Dekan mengesahkan surat, siap diunduh mahasiswa',
      createdAt: row.createdAt.toISOString(),
      actor: row.actor?.name ?? null,
    }));

    return NextResponse.json({ items, role: session.role });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memuat notifikasi';
    console.error('GET /api/notifications error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
