"use client";

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ShieldCheck, ChevronLeft, Bell, CheckCheck } from 'lucide-react';

export interface AdminHeaderProps {
  role: 'tendik' | 'pimpinan';
  title: string;
  onLogout: () => void;
  active: 'panel' | 'dashboard';
  /** Aksi tambahan khusus halaman (mis. tombol Kelola Tanda Tangan di panel). */
  actions?: React.ReactNode;
  /** Ganti peran dengan cepat (akun demo). Tidak ditampilkan bila kosong. */
  onSwitchRole?: (role: 'tendik' | 'pimpinan') => void;
}

interface NotifItem {
  id: string;
  requestId: string;
  ticketNumber: string;
  serviceName: string;
  message: string;
  createdAt: string;
  actor: string | null;
}

/** Navigasi antar halaman internal admin: semua tujuan benar-benar ada. */
const NAV_ITEMS = [
  { key: 'panel', href: '/admin', label: 'Panel Persuratan' },
  { key: 'dashboard', href: '/admin/dashboard', label: 'Statistik Layanan' },
] as const;

/** Label waktu singkat untuk daftar notifikasi. */
function waktuSingkat(iso: string): string {
  const d = new Date(iso);
  const menit = Math.round((Date.now() - d.getTime()) / 60000);
  if (menit < 1) return 'baru saja';
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

/**
 * Header bersama seluruh halaman internal admin FSTI: identitas portal,
 * sesi peran, notifikasi persetujuan, navigasi antar halaman, dan logout.
 */
export default function AdminHeader({ role, title, onLogout, active, actions, onSwitchRole }: AdminHeaderProps) {
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState<string>('');
  const panelRef = useRef<HTMLDivElement>(null);

  const kunciSeen = `fsti_notif_seen_${role}`;

  // Muat notifikasi + waktu "sudah dilihat" per peran; segarkan berkala.
  useEffect(() => {
    try {
      setSeenAt(localStorage.getItem(kunciSeen) || '');
    } catch {
      setSeenAt('');
    }
    let activeFetch = true;
    const muat = () => {
      fetch('/api/notifications')
        .then((res) => res.json())
        .then((json: { items?: NotifItem[] }) => {
          if (activeFetch && Array.isArray(json.items)) setNotifs(json.items);
        })
        .catch(() => {
          /* notifikasi bersifat pelengkap; panel tetap berfungsi */
        });
    };
    muat();
    const timer = setInterval(muat, 30000);
    return () => {
      activeFetch = false;
      clearInterval(timer);
    };
  }, [kunciSeen]);

  // Tutup panel saat klik di luar.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const baru = notifs.filter((n) => !seenAt || n.createdAt > seenAt).length;

  const tandaiDilihat = () => {
    const now = new Date().toISOString();
    try {
      localStorage.setItem(kunciSeen, now);
    } catch {
      /* penyimpanan lokal diblokir: badge tetap tampil sampai reload */
    }
    setSeenAt(now);
  };

  return (
    <header className="bg-slate-950/90 border-b border-slate-800 sticky top-0 z-40 backdrop-blur-md">
      <div className="container mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 relative flex-shrink-0">
            <Image
              src="/images/logofsti.png"
              alt="Logo FSTI"
              fill
              className="object-contain"
              sizes="40px"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-0.5 rounded font-mono font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                PORTAL INTERNAL ADMIN
              </span>
              <span className="text-xs text-slate-400 hidden sm:inline">
                Back-Office Layanan Terpadu FSTI
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-bold text-white leading-tight font-display">
              {title}
            </h1>
          </div>
        </div>

        <nav aria-label="Navigasi halaman admin" className="order-last sm:order-none w-full sm:w-auto">
          <ul className="flex flex-wrap items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = active === item.key;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center px-4 rounded-xl text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${
                      isActive
                        ? 'bg-primary-600 border-primary-600 text-white'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Info Peran Sesi & Aksi */}
        <div className="flex flex-wrap items-center gap-3 ml-auto">
          {onSwitchRole ? (
            <div className="bg-slate-800/90 px-2 py-1.5 rounded-xl border border-slate-700 flex items-center gap-2 text-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              <div role="group" aria-label="Ganti peran sesi" className="flex gap-1">
                {(['tendik', 'pimpinan'] as const).map((r) => {
                  const isActive = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (!isActive) onSwitchRole(r);
                      }}
                      title={r === 'tendik' ? 'Masuk sebagai Staf Tendik (Desy)' : 'Masuk sebagai Dekan / Pimpinan'}
                      className={`min-h-[32px] px-2.5 rounded-lg font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${
                        isActive
                          ? r === 'tendik'
                            ? 'bg-blue-600 text-white'
                            : 'bg-purple-600 text-white'
                          : 'text-slate-400 hover:text-white hover:bg-slate-700'
                      }`}
                    >
                      {r === 'tendik' ? 'Tendik' : 'Dekan'}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-slate-800/90 px-3 py-2 rounded-xl border border-slate-700 flex items-center gap-2 text-xs">
              <ShieldCheck className={`w-3.5 h-3.5 ${role === 'tendik' ? 'text-blue-400' : 'text-purple-400'}`} />
              <span className="text-slate-400 hidden md:inline">Sesi aktif:</span>
              <span className={`font-bold ${role === 'tendik' ? 'text-blue-300' : 'text-purple-300'}`}>
                {role === 'tendik' ? 'Staf Tendik (L1)' : 'Dekan / Pimpinan (L2)'}
              </span>
            </div>
          )}

          {actions}

          {/* Notifikasi persetujuan */}
          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => {
                setOpen((v) => !v);
                if (!open) tandaiDilihat();
              }}
              aria-label={`Notifikasi${baru > 0 ? `, ${baru} baru` : ''}`}
              aria-expanded={open}
              className="relative inline-flex min-h-[44px] items-center px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <Bell className="w-4 h-4" />
              {baru > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {baru > 9 ? '9+' : baru}
                </span>
              )}
            </button>

            {open && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                  <p className="text-xs font-bold text-white">Notifikasi Persetujuan</p>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <CheckCheck className="w-3 h-3" /> ditandai terbaca
                  </span>
                </div>
                {notifs.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-slate-400 text-center">
                    Belum ada aktivitas persetujuan.
                  </p>
                ) : (
                  <ul className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                    {notifs.map((n) => {
                      const isBaru = !seenAt || n.createdAt > seenAt;
                      return (
                        <li key={n.id}>
                          <Link
                            href={`/admin?tiket=${encodeURIComponent(n.ticketNumber)}`}
                            onClick={() => setOpen(false)}
                            className={`block px-4 py-3 hover:bg-slate-800/70 transition-colors ${isBaru ? 'bg-primary-950/30' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-white font-mono">{n.ticketNumber}</span>
                              <span className="text-[10px] text-slate-500 whitespace-nowrap">{waktuSingkat(n.createdAt)}</span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">{n.message}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                              {n.serviceName}
                              {n.actor ? ` · ${n.actor}` : ''}
                            </p>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[44px] items-center px-3 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 hover:text-rose-200 rounded-lg text-xs font-medium border border-rose-800/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            title="Keluar dari Panel Admin"
          >
            Logout
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Portal Publik</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
