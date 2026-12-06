"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Printer, ShieldCheck, ZoomIn, ZoomOut, PenTool, Check, X, Move } from 'lucide-react';
import { saveSignatureLayout, ttdDitampilkan, type LetterRequest } from '@/lib/letter-service';
import { bacaLayout, terapkanLayout, jepit, BATAS_LEBAR, BATAS_GESER, type TtdLayout } from '@/lib/ttd-layout';

/**
 * Pratinjau surat resmi dari template presisi (lib/surat/templates).
 *
 * Dokumen dirender sebagai HTML utuh di dalam iframe, memakai CSS yang sama
 * dengan generator PDF — kop, margin 25,4 mm, Times New Roman 12pt, dan letak
 * tanda tangan tidak berubah antara layar dan hasil unduhan.
 *
 * Pimpinan dapat mengatur tanda tangan langsung di dokumen ini (geser & tarik
 * sudut untuk ukuran), jadi tidak perlu menyetel posisi di panel terpisah.
 */

interface OfficialLetterViewProps {
  request: LetterRequest;
  onClose?: () => void;
  showPrintButton?: boolean;
  /** Mode tanam (panel admin): tanpa kontrol zoom. */
  embedded?: boolean;
  /** Izinkan pimpinan menggeser & mengubah ukuran tanda tangan di dokumen. */
  canEditSignature?: boolean;
  /** Dipanggil saat pejabat ini belum punya TTD dan pimpinan ingin mengunggahnya. */
  onRequestUpload?: (pejabat: { nama?: string; nip?: string }) => void;
}

const A4_W_MM = 210;
const A4_H_MM = 297;
const MM_TO_PX = 96 / 25.4;

export default function OfficialLetterView({
  request,
  onClose,
  showPrintButton = true,
  embedded = false,
  canEditSignature = false,
  onRequestUpload,
}: OfficialLetterViewProps) {
  const [html, setHtml] = useState<string | null>(null);
  const [jenis, setJenis] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [zoom, setZoom] = useState(embedded ? 0.72 : 0.85);
  const [ttdKosong, setTtdKosong] = useState(false);
  /** Server hanya menempel TTD setelah permohonan sampai ke pimpinan. */
  const [ttdTampil, setTtdTampil] = useState(ttdDitampilkan(request.status));
  /** Pejabat yang benar-benar menandatangani surat ini (ditentukan server). */
  const [pejabatTtd, setPejabatTtd] = useState<{ nama?: string; nip?: string }>({});
  const [docHeight, setDocHeight] = useState(A4_H_MM * MM_TO_PX);
  const [reloadKey, setReloadKey] = useState(0);

  // Mode atur tanda tangan
  const [editMode, setEditMode] = useState(false);
  const [layout, setLayout] = useState<TtdLayout | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [imgBox, setImgBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [seret, setSeret] = useState<{
    mode: 'geser' | 'ukuran';
    x: number;
    y: number;
    lebar: number;
    tinggi: number;
    lebarArea: number;
    tinggiArea: number;
    mulai: TtdLayout;
  } | null>(null);
  const [kursor, setKursor] = useState<'default' | 'grab' | 'nwse-resize'>('default');

  const frameRef = useRef<HTMLIFrameElement>(null);
  const lapisanRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<TtdLayout | null>(null);
  const awalRef = useRef<TtdLayout | null>(null);

  // Ambil HTML surat dari server (template dirender di server, tidak mengirim template ke klien).
  useEffect(() => {
    let active = true;
    setHtml(null);
    setError(null);
    fetch(`/api/surat-html/${request.id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Gagal memuat surat');
        return res.json() as Promise<{
          html: string;
          jenis: string;
          ttdTampil: boolean;
          pejabat: { nama: string; nip: string };
        }>;
      })
      .then((data) => {
        if (!active) return;
        setHtml(data.html);
        setJenis(data.jenis);
        setTtdTampil(data.ttdTampil);
        setPejabatTtd(data.pejabat ?? {});
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat surat');
      });
    return () => {
      active = false;
    };
  }, [request.id, reloadKey]);

  // Tinggi dokumen mengikuti isi surat (bisa lebih dari satu halaman).
  // Sekaligus deteksi apakah tanda tangan pejabat ini sudah diunggah.
  useEffect(() => {
    if (!html) return;
    const frame = frameRef.current;
    if (!frame) return;
    const ukur = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        setDocHeight(doc.documentElement.scrollHeight || A4_H_MM * MM_TO_PX);
        setTtdKosong(!doc.querySelector('.ruang-ttd img'));
      } catch {
        /* srcDoc same-origin, tidak terjadi */
      }
    };
    frame.addEventListener('load', ukur);
    ukur();
    return () => frame.removeEventListener('load', ukur);
  }, [html]);

  /**
   * Editor tanda tangan langsung di dokumen.
   *
   * Interaksi ditangani oleh lapisan transparan di ATAS iframe (bukan listener di
   * dalam dokumen surat): koordinat pointer jadi konsisten walau dokumen sedang
   * diperkecil dengan `scale`, dan tidak ada event yang "tertelan" iframe.
   * Geser badan tanda tangan = pindah, tarik kotak ungu di sudut = ubah ukuran.
   */
  useEffect(() => {
    if (!editMode || !html) return;
    const img = frameRef.current?.contentDocument?.querySelector<HTMLImageElement>('.ruang-ttd img');
    if (!img) {
      setSaveError('Tanda tangan pejabat ini belum diunggah.');
      setEditMode(false);
      return;
    }

    const awal = bacaLayout(img);
    awalRef.current = awal;
    layoutRef.current = awal;
    setLayout(awal);
    setSaveError(null);

    const styleAwal = img.getAttribute('style') ?? '';
    const dataAwal = { ...img.dataset };
    img.style.outline = '2px dashed rgba(124,58,237,0.9)';
    img.style.outlineOffset = '2px';
    img.style.pointerEvents = 'none';

    const ukur = () => {
      const r = img.getBoundingClientRect();
      setImgBox({ left: r.left, top: r.top, width: r.width, height: r.height });
    };
    ukur();

    return () => {
      img.style.cssText = '';
      img.setAttribute('style', styleAwal);
      Object.assign(img.dataset, dataAwal);
      setImgBox(null);
    };
  }, [editMode, html]);

  /** Skala tampilan kertas: px layar per px dokumen surat. */
  const skalaKertas = () => {
    const el = lapisanRef.current;
    if (!el || !el.offsetWidth) return 1;
    return el.getBoundingClientRect().width / el.offsetWidth;
  };

  /** Geometri tanda tangan di dalam dokumen surat (satuan px dokumen). */
  const geometriTtd = () => {
    const img = frameRef.current?.contentDocument?.querySelector<HTMLImageElement>('.ruang-ttd img');
    const area = img?.parentElement;
    if (!img || !area) return null;
    const ir = img.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    return {
      img,
      box: { left: ir.left, top: ir.top, width: ir.width, height: ir.height },
      lebarArea: ar.width,
      tinggiArea: ar.height,
    };
  };

  const onLapisanDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = geometriTtd();
    if (!g || !layoutRef.current) return;

    const skala = skalaKertas();
    const kotak = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - kotak.left) / skala;
    const py = (e.clientY - kotak.top) / skala;

    const sudutX = g.box.left + g.box.width;
    const sudutY = g.box.top + g.box.height;
    const diSudut = Math.abs(px - sudutX) <= 14 && Math.abs(py - sudutY) <= 14;
    const diGambar = px >= g.box.left - 2 && px <= sudutX + 2 && py >= g.box.top - 2 && py <= sudutY + 2;
    if (!diSudut && !diGambar) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setSeret({
      mode: diSudut ? 'ukuran' : 'geser',
      x: e.clientX,
      y: e.clientY,
      lebar: g.box.width,
      tinggi: g.box.height,
      lebarArea: g.lebarArea,
      tinggiArea: g.tinggiArea,
      mulai: { ...layoutRef.current },
    });
  };

  const onLapisanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const skala = skalaKertas();

    if (!seret) {
      // Umpan balik kursor saat mengarah ke tanda tangan / sudutnya.
      const g = geometriTtd();
      if (!g) return;
      const kotak = e.currentTarget.getBoundingClientRect();
      const px = (e.clientX - kotak.left) / skala;
      const py = (e.clientY - kotak.top) / skala;
      const sudutX = g.box.left + g.box.width;
      const sudutY = g.box.top + g.box.height;
      const diSudut = Math.abs(px - sudutX) <= 14 && Math.abs(py - sudutY) <= 14;
      const diGambar = px >= g.box.left && px <= sudutX && py >= g.box.top && py <= sudutY;
      setKursor(diSudut ? 'nwse-resize' : diGambar ? 'grab' : 'default');
      return;
    }

    const g = geometriTtd();
    if (!g) return;

    const dx = (e.clientX - seret.x) / skala;
    const dy = (e.clientY - seret.y) / skala;
    let berikut: TtdLayout;

    if (seret.mode === 'geser') {
      berikut = {
        widthPercent: seret.mulai.widthPercent,
        offsetXPercent: jepit(
          seret.mulai.offsetXPercent + (dx / seret.lebarArea) * 100,
          BATAS_GESER.min,
          BATAS_GESER.max
        ),
        offsetYPercent: jepit(
          seret.mulai.offsetYPercent + (dy / seret.tinggiArea) * 100,
          BATAS_GESER.min,
          BATAS_GESER.max
        ),
      };
    } else {
      berikut = {
        ...seret.mulai,
        widthPercent: jepit(((seret.lebar + dx) / seret.lebarArea) * 100, BATAS_LEBAR.min, BATAS_LEBAR.max),
      };
    }

    layoutRef.current = berikut;
    setLayout(berikut);
    terapkanLayout(g.img, berikut);

    const r = g.img.getBoundingClientRect();
    setImgBox({ left: r.left, top: r.top, width: r.width, height: r.height });
  };

  const onLapisanUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!seret) return;
    setSeret(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const mulaiAtur = () => {
    setSaveError(null);
    setEditMode(true);
  };

  const batalAtur = () => {
    const frame = frameRef.current;
    const img = frame?.contentDocument?.querySelector<HTMLImageElement>('.ruang-ttd img');
    if (img && awalRef.current) terapkanLayout(img, awalRef.current);
    setEditMode(false);
    setLayout(null);
    setSaveError(null);
  };

  const simpanAtur = async () => {
    if (!layout) return;
    if (!pejabatTtd.nip) {
      setSaveError('NIP penanda tangan tidak dikenali; muat ulang dokumen lalu coba lagi.');
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    try {
      // Wajib memakai NIP pejabat yang tercetak di surat: `request.signedNip`
      // masih kosong untuk surat yang belum disahkan, dan menebak dari sesi
      // bisa menulis posisi ke tanda tangan pejabat yang salah.
      await saveSignatureLayout({
        nip: pejabatTtd.nip,
        widthPercent: Number(layout.widthPercent.toFixed(2)),
        offsetXPercent: Number(layout.offsetXPercent.toFixed(2)),
        offsetYPercent: Number(layout.offsetYPercent.toFixed(2)),
      });
      setEditMode(false);
      setLayout(null);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan tanda tangan.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePdf = async () => {
    try {
      setIsGeneratingPdf(true);
      const res = await fetch(`/api/surat-pdf/${request.id}`, { method: 'POST' });
      if (!res.ok) throw new Error('Gagal menghasilkan PDF');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${request.ticketNumber || 'surat-resmi'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const lebarKertas = `calc(${A4_W_MM}mm * ${zoom})`;

  return (
    <div className={`${embedded ? '' : 'h-full '}flex flex-col`}>
      {/* Toolbar */}
      <div className="no-print letter-preview-toolbar sticky top-0 z-20 flex-none flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-primary-900 to-primary-800 text-white px-4 py-3 border-b border-primary-950/40">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <div className="min-w-0">
            <h4 className="font-semibold text-sm truncate">Dokumen Resmi Terverifikasi FSTI ITK</h4>
            <p className="text-[11px] text-primary-200 truncate">
              {request.ticketNumber} · {jenis ? `Template ${jenis}` : 'Memuat template'} · A4
              {!ttdTampil && (
                <span className="ml-1.5 text-primary-300">· TTD ditempel setelah sampai ke pimpinan</span>
              )}
              {ttdTampil && ttdKosong && (
                <span className="ml-1.5 text-amber-300">· TTD pejabat ini belum diunggah</span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canEditSignature && ttdTampil && !editMode && (
            ttdKosong ? (
              <button
                type="button"
                onClick={() => onRequestUpload?.(pejabatTtd)}
                disabled={!html}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-amber-400 text-amber-950 hover:bg-amber-300 border border-amber-300 transition-colors disabled:opacity-40"
                title="Unggah tanda tangan pejabat yang menandatangani surat ini"
              >
                <PenTool className="w-4 h-4" />
                <span>Unggah TTD</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={mulaiAtur}
                disabled={!html}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-white/10 hover:bg-white/20 border border-white/20 transition-colors disabled:opacity-40"
                title="Geser dan ubah ukuran tanda tangan langsung di dokumen"
              >
                <PenTool className="w-4 h-4" />
                <span>Atur TTD</span>
              </button>
            )
          )}
          <div className={`${embedded ? 'hidden' : 'hidden md:flex'} items-center gap-0.5 bg-white/10 rounded-lg p-0.5`}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 100) / 100))}
              className="p-1.5 rounded-md hover:bg-white/15 transition-colors disabled:opacity-40"
              disabled={zoom <= 0.5}
              aria-label="Perkecil tampilan dokumen"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 100) / 100))}
              className="p-1.5 rounded-md hover:bg-white/15 transition-colors disabled:opacity-40"
              disabled={zoom >= 1.6}
              aria-label="Perbesar tampilan dokumen"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
          {showPrintButton && (
            <button
              onClick={() => void handlePdf()}
              disabled={isGeneratingPdf || !html}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-primary-900 hover:bg-primary-50 rounded-lg text-sm font-semibold transition-colors shadow-sm disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>{isGeneratingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="px-3 py-2 text-primary-200 hover:text-white hover:bg-white/10 rounded-lg text-sm transition-colors"
            >
              Tutup
            </button>
          )}
        </div>
      </div>

      {/* Bar mode atur tanda tangan */}
      {editMode && (
        <div className="no-print flex-none flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-purple-50 border-b border-purple-200 text-purple-900">
          <p className="flex items-center gap-2 text-xs">
            <Move className="w-4 h-4 flex-shrink-0" />
            <span>
              Geser tanda tangan di dokumen; tarik kotak ungu di sudut kanan bawah untuk mengubah ukuran.
              <span className="ml-1.5 font-mono text-[11px] text-purple-700">
                {layout ? `${Math.round(layout.widthPercent)}%` : '—'}
              </span>
            </span>
          </p>
          <div className="flex items-center gap-2">
            {saveError && <span className="text-[11px] text-rose-600">{saveError}</span>}
            <button
              type="button"
              onClick={batalAtur}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-purple-300 text-purple-800 hover:bg-purple-100 transition-colors disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              Batal
            </button>
            <button
              type="button"
              onClick={() => void simpanAtur()}
              disabled={isSaving || !layout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition-colors disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {isSaving ? 'Menyimpan…' : 'Simpan Posisi'}
            </button>
          </div>
        </div>
      )}

      {/* Kertas */}
      <div className={`letter-preview-surface flex flex-col bg-slate-200/90 pt-5 pb-10 ${embedded ? 'letter-preview-embed' : 'flex-1 min-h-0 overflow-y-auto overscroll-contain'}`}>
        {error ? (
          <div className="mx-auto max-w-md rounded-xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-800">
            <p className="font-bold">Surat tidak dapat ditampilkan.</p>
            <p className="mt-1">{error}</p>
          </div>
        ) : !html ? (
          <div className="mx-auto flex items-center gap-3 text-sm text-slate-500 py-10">
            <span className="h-4 w-4 border-2 border-slate-400 border-t-primary-500 rounded-full animate-spin" />
            Memuat surat resmi…
          </div>
        ) : (
          <div className="mx-auto" style={{ width: lebarKertas, height: `${docHeight * zoom}px` }}>
            {/* Kertas selalu dirender selebar A4 lalu diperkecil dengan scale,
                supaya tata letak mm tidak berubah dan tidak ada bagian terpotong. */}
            <div
              className="relative"
              style={{
                width: `${A4_W_MM}mm`,
                height: `${docHeight}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
            >
              <iframe
                ref={frameRef}
                title={`Surat ${request.ticketNumber}`}
                srcDoc={html}
                sandbox="allow-same-origin"
                className="block rounded-sm bg-white shadow-lg ring-1 ring-slate-900/5"
                style={{
                  width: `${A4_W_MM}mm`,
                  height: `${docHeight}px`,
                  border: 0,
                }}
              />

              {/* Lapisan interaksi editor tanda tangan: menutupi kertas saat mode atur aktif. */}
              {editMode && (
                <div
                  ref={lapisanRef}
                  onPointerDown={onLapisanDown}
                  onPointerMove={onLapisanMove}
                  onPointerUp={onLapisanUp}
                  onPointerCancel={onLapisanUp}
                  className="absolute inset-0 z-10"
                  style={{ cursor: seret ? (seret.mode === 'ukuran' ? 'nwse-resize' : 'grabbing') : kursor, touchAction: 'none' }}
                >
                  {imgBox && (
                    <div
                      aria-hidden
                      className="absolute rounded-sm border-2 border-white bg-purple-600 shadow-md"
                      style={{
                        left: imgBox.left + imgBox.width - 7,
                        top: imgBox.top + imgBox.height - 7,
                        width: 14,
                        height: 14,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
