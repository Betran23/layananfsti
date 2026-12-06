import type { Metadata } from 'next';
import Link from 'next/link';
import OfficialLetterView from '@/components/letter/OfficialLetterView';
import type { LetterRequest } from '@/lib/letter-service';
import { prisma } from '@/lib/db';
import { toLetterRequestDTO } from '@/lib/request-mapper';

/**
 * Halaman dokumen resmi untuk mahasiswa (dibuka dari Cek Status).
 * Hanya permohonan berstatus "siap_diunduh" yang bisa dibuka; URL memakai
 * UUID permohonan (bukan nomor tiket) agar tidak mudah ditebak.
 */

export const metadata: Metadata = {
  title: 'Dokumen Resmi Permohonan',
  robots: 'noindex,nofollow',
};

export const dynamic = 'force-dynamic';

export default async function SuratPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const row = await prisma.letterRequest
    .findUnique({
      where: { id },
      include: {
        student: true,
        letterType: true,
        verifiedBy: true,
        signedBy: true,
        attachments: true,
        survey: true,
      },
    })
    .catch(() => null);

  if (!row || row.status !== 'siap_diunduh') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <div className="max-w-md space-y-3 text-center">
          <h1 className="text-xl font-bold font-display text-white">Dokumen belum tersedia</h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Surat resmi baru bisa diunduh setelah permohonan selesai diproses dan disahkan.
            Periksa kembali status permohonan pada halaman Cek Status.
          </p>
          <Link
            href="/tracking"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-primary-600 px-5 text-sm font-bold text-white transition-colors hover:bg-primary-500"
          >
            Kembali ke Cek Status
          </Link>
        </div>
      </main>
    );
  }

  const request = toLetterRequestDTO(row) as LetterRequest;

  return (
    <div className="h-[100dvh] bg-slate-200">
      <OfficialLetterView request={request} showPrintButton />
    </div>
  );
}
