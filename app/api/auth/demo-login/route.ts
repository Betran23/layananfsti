import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { ADMIN_COOKIE_NAME, createSessionToken, sessionCookieOptions } from '@/lib/auth';

/**
 * POST /api/auth/demo-login
 * Login cepat akun demo (tendik / pimpinan) untuk keperluan simulasi capstone.
 * Password demo diverifikasi server-side terhadap hash seed (prisma/seed.ts),
 * bukan dikirim dari klien. Hanya dua akun demo yang diizinkan; akun lain
 * wajib lewat /api/auth/login biasa.
 */

const DEMO_ACCOUNTS: Record<'tendik' | 'pimpinan', { email: string; password: string }> = {
  tendik: { email: 'desy.tendik@fsti.itk.ac.id', password: 'demo1234' },
  pimpinan: { email: 'dekan@fsti.itk.ac.id', password: 'demo1234' },
};

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { role?: string };
    const role = body.role === 'pimpinan' ? 'pimpinan' : body.role === 'tendik' ? 'tendik' : null;
    if (!role) {
      return NextResponse.json({ error: 'Peran demo tidak dikenal.' }, { status: 400 });
    }

    const demo = DEMO_ACCOUNTS[role];
    const user = await prisma.user.findUnique({ where: { email: demo.email } });
    if (!user || !bcrypt.compareSync(demo.password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'Akun demo belum ter-seed. Jalankan: npx prisma db seed' },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      nip: user.nip,
    };

    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(ADMIN_COOKIE_NAME, createSessionToken(sessionUser), sessionCookieOptions());
    return res;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Login demo gagal';
    console.error('POST /api/auth/demo-login error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
