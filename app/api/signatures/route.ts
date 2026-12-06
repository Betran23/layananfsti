import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getAdminSession } from '@/lib/auth';
import { DEFAULT_SIGNATURE_LAYOUT } from '@/lib/ttd-layout';

/**
 * Pengelolaan tanda tangan pimpinan, DIPISAH PER PENANDA TANGAN.
 *
 * Satu fakultas punya lebih dari satu pejabat penanda tangan (Dekan dan WD1).
 * Tanda tangan dikenali dari NIP penanda tangan (`signerNip`), bukan dari
 * "satu tanda tangan aktif milik role pimpinan" — supaya mengunggah TTD WD1
 * tidak menghapus TTD Dekan.
 *
 * Semua endpoint menerima `nip` (query untuk GET, body untuk PUT/PATCH/DELETE).
 * Tanpa `nip`, dipakai NIP user yang sedang login.
 */

/** Menentukan NIP target: dari permintaan, atau dari sesi login. */
function nipTarget(session: { nip?: string | null }, nip?: string | null): string | null {
  return nip || session.nip || null;
}

/** Mencari user pimpinan pemilik NIP tersebut, untuk kolom userId. */
async function userUntukNip(nip: string) {
  return prisma.user.findFirst({ where: { nip }, select: { id: true, nip: true, name: true } });
}

function keDto(sig: {
  dataUrl: string | null;
  fileName: string;
  fileSize: number | null;
  uploadedAt: Date;
  signerName: string | null;
  signerNip: string | null;
  widthPercent: number;
  offsetXPercent: number;
  offsetYPercent: number;
}) {
  return {
    dataUrl: sig.dataUrl,
    fileName: sig.fileName,
    size: sig.fileSize ?? 0,
    uploadedAt: sig.uploadedAt.toISOString(),
    signerName: sig.signerName ?? undefined,
    signerNip: sig.signerNip ?? undefined,
    widthPercent: sig.widthPercent,
    offsetXPercent: sig.offsetXPercent,
    offsetYPercent: sig.offsetYPercent,
  };
}

/**
 * GET /api/signatures?nip=...
 * Tanda tangan aktif untuk satu penanda tangan. `signature: null` bila belum ada.
 */
export async function GET(req: Request) {
  try {
    const session = await getAdminSession();
    const nip = nipTarget(
      session ?? {},
      new URL(req.url).searchParams.get('nip')
    );

    if (!nip) {
      return NextResponse.json({ signature: null });
    }

    const signature = await prisma.signature.findFirst({
      where: { isActive: true, signerNip: nip },
      orderBy: { uploadedAt: 'desc' },
    });

    return NextResponse.json({ signature: signature ? keDto(signature) : null });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memuat tanda tangan';
    console.error('GET /api/signatures error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface PutBody {
  dataUrl?: string;
  fileName: string;
  size?: number;
  signerName?: string;
  signerNip?: string;
  widthPercent?: number;
  offsetXPercent?: number;
  offsetYPercent?: number;
}

/**
 * PUT /api/signatures
 * Simpan tanda tangan untuk satu penanda tangan (NIP di body).
 * Hanya tanda tangan lama MILIK PENANDA TANGAN ITU yang dinonaktifkan.
 */
export async function PUT(req: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
    }
    if (session.role !== 'pimpinan') {
      return NextResponse.json(
        { error: 'Hanya pimpinan yang dapat mengelola tanda tangan.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as PutBody;
    if (!body?.fileName || !body?.dataUrl) {
      return NextResponse.json({ error: 'Berkas tanda tangan tidak lengkap.' }, { status: 400 });
    }

    const nip = nipTarget(session, body.signerNip);
    if (!nip) {
      return NextResponse.json(
        { error: 'NIP penanda tangan tidak diketahui. Pilih permohonan yang sudah menetapkan pejabat.' },
        { status: 400 }
      );
    }

    const pemilik = await userUntukNip(nip);
    const userId = pemilik?.id ?? session.id;

    const result = await prisma.$transaction(async (tx) => {
      await tx.signature.updateMany({
        where: { signerNip: nip, isActive: true },
        data: { isActive: false },
      });
      return tx.signature.create({
        data: {
          userId,
          dataUrl: body.dataUrl,
          fileName: body.fileName,
          fileSize: body.size,
          signerName: body.signerName ?? pemilik?.name,
          signerNip: nip,
          widthPercent: body.widthPercent ?? DEFAULT_SIGNATURE_LAYOUT.widthPercent,
          offsetXPercent: body.offsetXPercent ?? DEFAULT_SIGNATURE_LAYOUT.offsetXPercent,
          offsetYPercent: body.offsetYPercent ?? DEFAULT_SIGNATURE_LAYOUT.offsetYPercent,
          isActive: true,
        },
      });
    });

    return NextResponse.json({ signature: keDto(result) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menyimpan tanda tangan';
    console.error('PUT /api/signatures error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface PatchBody {
  nip?: string;
  widthPercent?: number;
  offsetXPercent?: number;
  offsetYPercent?: number;
}

/**
 * PATCH /api/signatures
 * Perbarui HANYA pengaturan ukuran & posisi tanda tangan aktif (tanpa mengunggah
 * ulang gambar). Dipakai editor langsung di pratinjau dokumen.
 */
export async function PATCH(req: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
    }
    if (session.role !== 'pimpinan') {
      return NextResponse.json(
        { error: 'Hanya pimpinan yang dapat mengatur tanda tangan.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as PatchBody;
    // NIP wajib eksplisit, tanpa fallback ke NIP sesi. Dulu di sini jatuh ke
    // NIP sesi, sehingga mengatur posisi TTD WD1 saat login sebagai Dekan
    // justru menulis ke TTD Dekan — di layar posisinya tampak kembali semula.
    const nip = body.nip;
    if (!nip) {
      return NextResponse.json(
        { error: 'NIP penanda tangan wajib dikirim saat menyimpan posisi tanda tangan.' },
        { status: 400 }
      );
    }

    const angka = [body.widthPercent, body.offsetXPercent, body.offsetYPercent];
    if (angka.some((n) => n !== undefined && !Number.isFinite(n))) {
      return NextResponse.json({ error: 'Nilai pengaturan tidak valid.' }, { status: 400 });
    }

    const data: Record<string, number> = {};
    if (body.widthPercent !== undefined) data.widthPercent = body.widthPercent;
    if (body.offsetXPercent !== undefined) data.offsetXPercent = body.offsetXPercent;
    if (body.offsetYPercent !== undefined) data.offsetYPercent = body.offsetYPercent;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Tidak ada pengaturan yang dikirim.' }, { status: 400 });
    }

    const updated = await prisma.signature.updateMany({
      where: { isActive: true, signerNip: nip },
      data,
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: 'Tanda tangan pejabat ini belum diunggah.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menyimpan pengaturan tanda tangan';
    console.error('PATCH /api/signatures error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/signatures?nip=...
 * Hapus tanda tangan aktif milik satu penanda tangan.
 */
export async function DELETE(req: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
    }
    if (session.role !== 'pimpinan') {
      return NextResponse.json(
        { error: 'Hanya pimpinan yang dapat menghapus tanda tangan.' },
        { status: 403 }
      );
    }

    const nip = nipTarget(session, new URL(req.url).searchParams.get('nip'));
    if (!nip) {
      return NextResponse.json({ error: 'NIP penanda tangan tidak diketahui.' }, { status: 400 });
    }

    const deleted = await prisma.signature.deleteMany({
      where: { isActive: true, signerNip: nip },
    });

    return NextResponse.json({ deleted: deleted.count });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menghapus tanda tangan';
    console.error('DELETE /api/signatures error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
