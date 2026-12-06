import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer';
import { prisma } from '@/lib/db';
import { toLetterRequestDTO } from '@/lib/request-mapper';
import { renderSuratHtml } from '@/lib/surat/render';
import type { LetterRequest } from '@/lib/letter-service';

/**
 * POST /api/surat-pdf/[id]
 * Membuat PDF A4 dari template surat presisi yang sama dengan pratinjau.
 * Ukuran & margin berasal dari CSS template (@page A4, margin 0 + padding halaman),
 * jadi hasil cetak identik dengan PDF acuan resmi.
 */

export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let browser;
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

    if (!row || row.status !== 'siap_diunduh') {
      return NextResponse.json({ error: 'Surat belum tersedia.' }, { status: 404 });
    }

    const request = toLetterRequestDTO(row) as LetterRequest;
    const result = await renderSuratHtml(request);
    if (!result) {
      return NextResponse.json(
        { error: 'Jenis layanan ini belum memiliki template surat presisi.' },
        { status: 422 }
      );
    }

    browser = await puppeteer.launch({
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
    });
    const page = await browser.newPage();
    await page.setContent(result.html, { waitUntil: 'load' });
    await page.evaluateHandle('document.fonts.ready');
    await page.emulateMediaType('print');

    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${request.ticketNumber || 'surat-fsti'}.pdf"`,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal membuat PDF';
    console.error('POST /api/surat-pdf error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}
