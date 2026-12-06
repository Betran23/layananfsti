"use client";

import React, { useEffect, useRef, useState } from 'react';
import {
  PenTool,
  Upload,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ImageIcon,
  Info,
  X,
} from 'lucide-react';
import {
  SignatureData,
  getSignature,
  saveSignature,
  removeSignature,
} from '@/lib/letter-service';
import { rapikanTandaTangan } from '@/lib/rapikan-ttd';

interface SignatureManagerProps {
  /** Info nama pejabat, untuk disimpan sebagai metadata tanda tangan. */
  signerName?: string;
  /** Info NIP pejabat, untuk disimpan sebagai metadata tanda tangan. */
  signerNip?: string;
  /** Callback dipanggil setiap tanda tangan disimpan / dihapus (untuk refresh pratinjau). */
  onChange?: (signature: SignatureData | null) => void;
  className?: string;
}

const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ACCEPTED_TYPES = ['image/png'];

export default function SignatureManager({
  signerName,
  signerNip,
  onChange,
  className = '',
}: SignatureManagerProps) {
  const [signature, setSignature] = useState<SignatureData | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getSignature(signerNip).then((sig) => {
      if (!active) return;
      setSignature(sig);
    });
    return () => {
      active = false;
    };
  }, [signerNip]);

  const notify = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3500);
  };

  const handleFile = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Format berkas harus PNG (latar transparan dianjurkan).');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError('Ukuran berkas melebihi 2 MB. Mohon kompres gambar terlebih dahulu.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError('Gagal membaca berkas tanda tangan.');
        return;
      }
      void (async () => {
        try {
          // Pangkas padding kosong agar tanda tangan tampil dengan rasio tinta asli.
          let siapSimpan = dataUrl;
          try {
            siapSimpan = await rapikanTandaTangan(dataUrl);
          } catch {
            // Gagal memangkas bukan alasan menolak unggahan; pakai berkas asli.
          }
          const saved = await saveSignature({
            dataUrl: siapSimpan,
            fileName: file.name,
            size: file.size,
            uploadedAt: new Date().toISOString(),
            signerName,
            signerNip,
          });
          setSignature(saved);
          onChange?.(saved);
          notify('Tanda tangan berhasil disimpan ke database. Otomatis ditempelkan pada seluruh surat.');
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.');
        }
      })();
    };
    reader.onerror = () => setError('Terjadi kesalahan saat membaca berkas.');
    reader.readAsDataURL(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    // reset agar memilih file yang sama tetap memicu onChange
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleRemove = async () => {
    if (!confirm('Hapus tanda tangan tersimpan? Surat berikutnya akan memakai tanda tangan contoh sampai Anda mengunggah ulang.')) {
      return;
    }
    try {
      await removeSignature(signerNip);
      setSignature(null);
      onChange?.(null);
      setError(null);
      notify('Tanda tangan berhasil dihapus dari database.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus tanda tangan.');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className={`bg-white border border-gray-200 rounded-2xl p-5 shadow-sm ${className}`}>
      <div className="flex items-center gap-2 mb-1">
        <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
          <PenTool className="w-4 h-4" />
        </div>
        <div>
          <h3 className="font-bold text-gray-900 text-sm">Tanda Tangan Pejabat</h3>
          <p className="text-[11px] text-gray-500">
            {signerName ? (
              <>
                Untuk <strong className="text-gray-700">{signerName}</strong>
                {signerNip ? <span className="font-mono"> · {signerNip}</span> : null}
              </>
            ) : (
              'Unggah sekali, otomatis ditempelkan pada surat yang ditandatangani pejabat ini.'
            )}
          </p>
        </div>
      </div>

      {/* Pesan error / sukses */}
      {error && (
        <div className="mt-3 flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {success && (
        <div className="mt-3 flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Preview tanda tangan tersimpan */}
      {signature ? (
        <div className="mt-4 space-y-4">
          {/* Panduan pengaturan posisi: dilakukan langsung di pratinjau dokumen */}
          <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3.5">
            <p className="text-xs font-semibold text-purple-900">Atur ukuran & posisi di dokumen</p>
            <p className="mt-1 text-[11px] leading-relaxed text-purple-800">
              Buka pratinjau surat, klik <strong>Atur TTD</strong> di toolbar dokumen, lalu geser tanda
              tangan dan tarik sudut kanannya. Perubahan terlihat persis seperti hasil PDF.
            </p>
          </div>

          {/* Metadata berkas */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 pt-1 border-t border-gray-100">
            <span className="flex items-center gap-1.5 truncate">
              <ImageIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">{signature.fileName}</span>
              <span className="text-gray-400">· {formatSize(signature.size)}</span>
            </span>
            <span className="text-gray-400">Diunggah {formatDate(signature.uploadedAt)}</span>
          </div>

          {/* Ganti / hapus */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Ganti Tanda Tangan</span>
            </button>
            <button
              onClick={handleRemove}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-300 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className={`mt-4 cursor-pointer rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center transition-colors ${
            isDragging
              ? 'border-purple-500 bg-purple-50'
              : 'border-gray-300 hover:border-purple-400 hover:bg-gray-50'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center mb-3">
            <Upload className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-gray-800">
            Klik atau tarik berkas <span className="text-purple-600">PNG</span> ke sini
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            Latar transparan dianjurkan · Maks. 2 MB
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,.png"
        className="hidden"
        onChange={handleInputChange}
      />

      {/* Catatan bantuan */}
      <div className="mt-4 flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px]">
        <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-slate-400" />
        <span>
          Gunakan PNG beresolusi tinggi agar hasil cetak tajam. Ukuran & posisi diatur langsung di
          pratinjau dokumen: klik <strong>Atur TTD</strong>, geser tanda tangan, lalu simpan.
        </span>
      </div>
    </div>
  );
}
