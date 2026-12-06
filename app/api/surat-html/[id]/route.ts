import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getAdminSession } from '@/lib/auth';
import { toLetterRequestDTO } from '@/lib/request-mapper';
import { renderSuratHtml } from '@/lib/surat/render';
import type { LetterRequest } from '@/lib/letter-service';
import { ttdDitampilkan } from '@/lib/letter-service';

/**
 * GET /api/surat-html/[id]
 * Mengembalikan HTML surat resmi dari template presisi (lib/surat/templates).
 * - Admin (tendik/pimpinan): boleh pratinjau semua status (draft sebelum disahkan).
 * - Publik: hanya permohonan yang sudah disahkan (siap_diunduh).
 */

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = await prisma.letterRequest.findUnique({
      where: { id },
      include: {
        student: true,
        letterType: true,
        verifiedBy: true,
        signedBy: true,
        attachments: true,
        survey: true,
      },
    });

    if (!row) {
      return NextResponse.json({ error: 'Surat tidak ditemukan.' }, { status: 404 });
    }

    const session = await getAdminSession();
    if (!session && row.status !== 'siap_diunduh') {
      return NextResponse.json({ error: 'Surat belum tersedia.' }, { status: 404 });
    }

    const dto = toLetterRequestDTO(row) as LetterRequest;
    const result = await renderSuratHtml(dto);
    if (!result) {
      return NextResponse.json(
        { error: 'Jenis layanan ini belum memiliki template surat presisi.' },
        { status: 422 }
      );
    }

    // Klien perlu tahu apakah TTD memang sengaja belum ditempel (masih draft
    // tendik), supaya tidak menampilkan tombol "Unggah TTD" yang menyesatkan.
    return NextResponse.json({ ...result, ttdTampil: ttdDitampilkan(dto.status) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memuat surat';
    console.error('GET /api/surat-html error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
