"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { AlertCircle, CheckCircle2, Clock, RotateCcw, BarChart3 } from 'lucide-react';
import { getAllRequests, LetterRequest } from '@/lib/letter-service';
import AdminHeader from '@/components/layout/AdminHeader';

/**
 * Dashboard Statistik Layanan (internal admin).
 * Menjawab: produk layanan mana dan layanan mana yang paling sering
 * dipakai mahasiswa. Semua angka agregat dari /api/requests (data riil),
 * bukan statistik karangan.
 *
 * Catatan tampilan (antislop, R-31):
 * - Bar horizontal, bukan grid kartu seragam: angka besar dibandingkan
 *   langsung, panjang bar = nilai riil.
 * - Warna status memakai palet badge yang sudah ada (amber/blue/purple/emerald/rose).
 */

type LoadState = 'loading' | 'ready' | 'error';

interface ServiceRow {
  name: string;
  total: number;
  byStatus: Record<LetterRequest['status'], number>;
}

interface ProgramRow {
  name: string;
  degree: string;
  total: number;
}

const STATUS_ORDER: { key: LetterRequest['status']; label: string; bar: string; text: string }[] = [
  { key: 'diajukan', label: 'Menunggu Tendik', bar: 'bg-amber-500', text: 'text-amber-300' },
  { key: 'menunggu_pimpinan', label: 'Menunggu Pimpinan', bar: 'bg-blue-500', text: 'text-blue-300' },
  { key: 'siap_diunduh', label: 'Selesai', bar: 'bg-emerald-500', text: 'text-emerald-300' },
  { key: 'ditolak', label: 'Perlu Revisi', bar: 'bg-rose-500', text: 'text-rose-300' },
];
const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];
const MONTHS_LONG_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Warna donat prodi: deret primary-terang → slate, kontras di bg slate-800. */
const DONUT_COLORS = ['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff', '#94a3b8'];

interface ProgramSlice {
  name: string;
  degree: string;
  total: number;
  pct: number;
}

/** Komposisi prodi: total dan persentase, urut terbanyak. */
function buildProgramSlices(requests: LetterRequest[]): ProgramSlice[] {
  const map = new Map<string, { name: string; degree: string; total: number }>();
  let valid = 0;
  for (const r of requests) {
    if (!r.studyProgram) continue;
    valid += 1;
    const key = `${r.studyProgram}|${r.degree}`;
    const row = map.get(key) ?? { name: r.studyProgram, degree: r.degree, total: 0 };
    row.total += 1;
    map.set(key, row);
  }
  return Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .map((row) => ({ ...row, pct: valid > 0 ? (row.total / valid) * 100 : 0 }));
}

/** Segmen path donat (SVG arc), mulai jam 12 searah jarum jam. */
function donutArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  // Sudut 0° = jam 12, searah jarum jam.
  const rad1 = ((startAngle - 90) * Math.PI) / 180;
  const rad2 = ((endAngle - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad1);
  const y1 = cy + r * Math.sin(rad1);
  const x2 = cx + r * Math.cos(rad2);
  const y2 = cy + r * Math.sin(rad2);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

interface MonthPoint {
  month: number;
  total: number;
}

interface YearTotal {
  year: number;
  total: number;
}

/** "YYYY-MM-DD HH:mm" → Date (tanpa TZ shift). */
function parseCreatedAt(value: string): Date | null {
  const d = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Hitungan permohonan per kombinasi tahun-bulan ("2026-9"). */
function buildMonthlyCounts(requests: LetterRequest[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of requests) {
    const d = parseCreatedAt(r.createdAt);
    if (!d) continue;
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** Total permohonan per tahun kalender, urut naik. */
function buildYearTotals(requests: LetterRequest[]): YearTotal[] {
  const map = new Map<number, number>();
  for (const r of requests) {
    const d = parseCreatedAt(r.createdAt);
    if (!d) continue;
    const y = d.getFullYear();
    map.set(y, (map.get(y) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([year, total]) => ({ year, total }))
    .sort((a, b) => a.year - b.year);
}

function buildServiceRows(requests: LetterRequest[]): ServiceRow[] {
  const map = new Map<string, ServiceRow>();
  for (const r of requests) {
    let row = map.get(r.serviceName);
    if (!row) {
      row = {
        name: r.serviceName,
        total: 0,
        byStatus: {
          diajukan: 0,
          diverifikasi_tendik: 0,
          menunggu_pimpinan: 0,
          siap_diunduh: 0,
          ditolak: 0,
        },
      };
      map.set(r.serviceName, row);
    }
    row.total += 1;
    row.byStatus[r.status] += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

function buildProgramRows(requests: LetterRequest[]): ProgramRow[] {
  const map = new Map<string, ProgramRow>();
  for (const r of requests) {
    const key = `${r.studyProgram}|${r.degree}`;
    let row = map.get(key);
    if (!row) {
      row = { name: r.studyProgram, degree: r.degree, total: 0 };
      map.set(key, row);
    }
    row.total += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export default function AdminDashboardPage() {
  const [role, setRole] = useState<'tendik' | 'pimpinan'>('tendik');
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [requests, setRequests] = useState<LetterRequest[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [visits, setVisits] = useState<{ total: number; bulanIni: number; hariIni: number } | null>(null);

  // Angka kunjungan situs (hitung sekali per sesi browser di halaman publik).
  useEffect(() => {
    if (!isAuthenticated) return;
    fetch('/api/kunjungan')
      .then((res) => res.json())
      .then((json: { ok?: boolean; total?: number; bulanIni?: number; hariIni?: number }) => {
        if (json.ok) setVisits({ total: json.total ?? 0, bulanIni: json.bulanIni ?? 0, hariIni: json.hariIni ?? 0 });
      })
      .catch(() => {
        /* panel statistik lain tetap tampil */
      });
  }, [isAuthenticated]);

  const loadRequests = async (isRetry = false) => {
    if (!isRetry) setState('loading');
    setErrorMessage(null);
    try {
      const data = await getAllRequests();
      setRequests(data);
      setState('ready');
      setLastRefresh(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      if (err instanceof Error && err.message.includes('Tidak terautentikasi')) {
        setIsAuthenticated(false);
        return;
      }
      setState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat data.');
    }
  };

  // Pulihkan sesi dari cookie, lalu muat data.
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/auth/me');
        const data = (await res.json()) as { user: { role: 'tendik' | 'pimpinan' } | null };
        if (data.user) {
          setRole(data.user.role);
          setIsAuthenticated(true);
          await loadRequests();
        }
      } catch {
        /* tanpa sesi: tetap di layar login */
      } finally {
        setAuthChecked(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* abaikan */
    }
    setIsAuthenticated(false);
    setRequests([]);
  };

  /** Ganti peran tanpa mengetik ulang: logout lalu login demo peran tujuan. */
  const handleSwitchRole = async (target: 'tendik' | 'pimpinan') => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* abaikan */
    }
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: target }),
      });
      if (!res.ok) throw new Error();
      window.location.reload();
    } catch {
      setIsAuthenticated(false);
    }
  };

  const monthlyCounts = useMemo(() => buildMonthlyCounts(requests), [requests]);
  const yearTotals = useMemo(() => buildYearTotals(requests), [requests]);
  const years = yearTotals.map((y) => y.year);
  const activeYear =
    selectedYear !== null && years.includes(selectedYear)
      ? selectedYear
      : years.length > 0
        ? years[years.length - 1]
        : null;
  const monthPoints: MonthPoint[] =
    activeYear !== null
      ? Array.from({ length: 12 }, (_, m) => ({
          month: m,
          total: monthlyCounts.get(`${activeYear}-${m}`) ?? 0,
        }))
      : [];
  const maxMonth = Math.max(1, ...monthPoints.map((p) => p.total));
  const trendAriaLabel =
    activeYear !== null
      ? `Tren permohonan tahun ${activeYear}: ${monthPoints
          .filter((p) => p.total > 0)
          .map((p) => `${MONTHS_SHORT_ID[p.month]} ${p.total}`)
          .join(', ')}`
      : 'Belum ada data tren.';
  const maxYearTotal = Math.max(1, ...yearTotals.map((y) => y.total));
  // Periode aktif: bulan tertentu di tahun aktif, atau seluruh tahun.
  const periodRequests = useMemo(() => {
    if (activeYear === null) return requests;
    if (selectedMonth === null) {
      return requests.filter((r) => parseCreatedAt(r.createdAt)?.getFullYear() === activeYear);
    }
    return requests.filter((r) => {
      const d = parseCreatedAt(r.createdAt);
      return d !== null && d.getFullYear() === activeYear && d.getMonth() === selectedMonth;
    });
  }, [requests, activeYear, selectedMonth]);
  const serviceRows = useMemo(() => buildServiceRows(periodRequests), [periodRequests]);
  const programSlices = useMemo(() => buildProgramSlices(periodRequests), [periodRequests]);
  const maxService = serviceRows.length > 0 ? serviceRows[0].total : 0;
  const periodLabel =
    activeYear === null
      ? 'semua tahun'
      : selectedMonth === null
        ? `tahun ${activeYear}`
        : `${MONTHS_LONG_ID[selectedMonth]} ${activeYear}`;
  const donutSegments = useMemo(() => {
    const total = programSlices.reduce((sum, s) => sum + s.total, 0);
    let angle = 0;
    return programSlices.map((slice, i) => {
      const sweep = total > 0 ? (slice.total / total) * 360 : 0;
      const seg = {
        path: total > 0 ? donutArc(60, 60, 52, angle, angle + Math.max(sweep, 0.5)) : '',
        color: DONUT_COLORS[i % DONUT_COLORS.length],
        slice,
        startAngle: angle,
      };
      angle += sweep;
      return seg;
    });
  }, [programSlices]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-400 flex items-center justify-center font-sans">
        <div className="flex items-center gap-3 text-sm">
          <div className="w-5 h-5 border-2 border-slate-600 border-t-primary-500 rounded-full animate-spin" />
          Memeriksa sesi…
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-4 py-12 font-sans">
        <div className="max-w-md w-full space-y-4 text-center">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-xl font-bold text-white font-display">Akses Terbatas</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Statistik layanan hanya dapat diakses oleh staf tendik dan pimpinan FSTI.
          </p>
          <a
            href="/admin"
            className="inline-flex min-h-[44px] items-center px-5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
          >
            Buka Halaman Login Admin
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans">
      <AdminHeader
        role={role}
        title="Statistik Layanan Mahasiswa"
        onLogout={() => void handleLogout()}
        active="dashboard"
        onSwitchRole={(r) => void handleSwitchRole(r)}
      />

      <main className="container mx-auto px-4 py-8 flex-1">
        {/* Bagian atas: ringkasan sumber data + aksi muat ulang */}
        <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
          <div>
            <h2 className="text-xl font-bold text-white font-display">Rekap &amp; Tren Permohonan Layanan</h2>
            <p className="text-xs text-slate-400 mt-1">
              {state === 'ready' && lastRefresh
                ? `${requests.length} permohonan terdata · data per ${lastRefresh} Waktu Indonesia Barat`
                : 'Dihitung dari seluruh permohonan surat yang masuk ke portal'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRequests(true)}
            disabled={state === 'loading'}
            className="inline-flex min-h-[44px] items-center gap-1.5 px-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Muat Ulang Data
          </button>
        </div>

        {/* Memuat */}
        {state === 'loading' && (
          <div className="border border-slate-700 rounded-2xl bg-slate-800/60 py-16 flex flex-col items-center gap-3 text-sm text-slate-400">
            <div className="w-6 h-6 border-2 border-slate-600 border-t-primary-500 rounded-full animate-spin" />
            Memuat data permohonan…
          </div>
        )}

        {/* Gagal */}
        {state === 'error' && (
          <div className="border border-rose-800/60 rounded-2xl bg-rose-950/40 py-12 px-6 flex flex-col items-center gap-3 text-center">
            <AlertCircle className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-semibold text-rose-200">Gagal memuat data permohonan.</p>
            <p className="text-xs text-rose-300/80">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void loadRequests(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-4 mt-1 bg-rose-900/60 hover:bg-rose-800 text-rose-100 rounded-xl text-xs font-semibold border border-rose-700/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Coba Lagi
            </button>
          </div>
        )}

        {/* Siap */}
        {state === 'ready' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Kunjungan situs: dihitung sekali per sesi browser di halaman publik. */}
            <section
              aria-labelledby="stat-kunjungan"
              className="xl:col-span-12 bg-slate-800/80 border border-slate-700 rounded-2xl p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div>
                  <h3 id="stat-kunjungan" className="text-sm font-bold text-white font-display">
                    Kunjungan Situs
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Satu kunjungan dihitung sekali per sesi browser, zona waktu WITA.
                  </p>
                </div>
                <p className="text-xs text-slate-400">
                  Hari ini:{' '}
                  <span className="text-lg font-bold text-white tabular-nums">
                    {visits ? new Intl.NumberFormat('id-ID').format(visits.hariIni) : '…'}
                  </span>
                </p>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { label: 'Hari Ini', nilai: visits?.hariIni },
                  { label: 'Bulan Ini', nilai: visits?.bulanIni },
                  { label: 'Total', nilai: visits?.total },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl bg-slate-900/60 border border-slate-700/60 p-3">
                    <p className="text-[11px] text-slate-400">{k.label}</p>
                    <p className="mt-0.5 text-xl font-bold text-white tabular-nums">
                      {k.nilai === undefined ? '…' : new Intl.NumberFormat('id-ID').format(k.nilai)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            {/* Tren waktu: kolom vertikal per bulan + total per tahun.
                Bentuk beda dari bar horizontal ranking: deret waktu dibaca
                kiri-ke-kanan, ketinggian kolom = nilai bulan itu. */}
            <section
              aria-labelledby="stat-tren"
              className="xl:col-span-12 bg-slate-800/80 border border-slate-700 rounded-2xl p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div>
                  <h3 id="stat-tren" className="text-sm font-bold text-white font-display">
                    Tren Permohonan per Bulan
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-xl">
                    Jumlah permohonan tiap bulan pada tahun terpilih. Klik batang bulan untuk menyaring
                    rekap layanan dan program studi pada bulan itu, klik lagi untuk kembali ke rekap tahunan.
                  </p>
                </div>
                {years.length > 1 && (
                  <div role="group" aria-label="Pilih tahun tren" className="flex flex-wrap gap-2">
                    {yearTotals.map((y) => {
                      const isActive = y.year === activeYear;
                      return (
                        <button
                          key={y.year}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setSelectedYear(y.year)}
                          className={`inline-flex min-h-[44px] items-center px-4 rounded-xl text-xs font-semibold border font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${
                            isActive
                              ? 'bg-primary-600 border-primary-600 text-white'
                              : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                          }`}
                        >
                          {y.year}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {monthPoints.length === 0 ? (
                <div className="py-12 flex flex-col items-center gap-2 text-center">
                  <Clock className="w-7 h-7 text-slate-600" />
                  <p className="text-sm text-slate-400">Belum ada permohonan dengan tanggal valid untuk ditampilkan.</p>
                </div>
              ) : (
                <>
                  {/* Grafik kolom: 12 bulan penuh; bulan kosong tetap tampil sebagai nol
                      (tanda jujur tidak ada pengajuan). Batang = tombol filter periode. */}
                  <div
                    role="img"
                    aria-label={trendAriaLabel}
                    className="mt-6 flex items-end gap-1 sm:gap-1.5 h-36 sm:h-44 border-b border-slate-700"
                  >
                    {monthPoints.map((p) => {
                      const isMonthSelected = selectedMonth === p.month;
                      return (
                        <button
                          key={p.month}
                          type="button"
                          aria-pressed={isMonthSelected}
                          disabled={p.total === 0 && !isMonthSelected}
                          onClick={() => setSelectedMonth(isMonthSelected ? null : p.month)}
                          title={`${MONTHS_LONG_ID[p.month]} ${activeYear}: ${p.total} permohonan`}
                          className="flex-1 min-w-0 h-full flex flex-col items-center justify-end rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 disabled:cursor-default"
                        >
                          {p.total > 0 ? (
                            <>
                              <span className="text-[10px] font-bold text-slate-300 mb-1">{p.total}</span>
                              <span
                                className={`w-full max-w-[30px] rounded-t-md transition-colors ${
                                  isMonthSelected
                                    ? 'bg-primary-400'
                                    : 'bg-primary-600 hover:bg-primary-500'
                                }`}
                                style={{ height: `${(p.total / maxMonth) * 100}%` }}
                              />
                            </>
                          ) : (
                            <span className="w-full max-w-[30px] h-0.5 rounded bg-slate-700/70" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1 sm:gap-1.5 mt-1.5" aria-hidden="true">
                    {monthPoints.map((p) => (
                      <span
                        key={p.month}
                        className={`flex-1 min-w-0 text-center text-[10px] font-mono ${
                          selectedMonth === p.month ? 'text-primary-300 font-bold' : 'text-slate-400'
                        }`}
                      >
                        {MONTHS_SHORT_ID[p.month]}
                      </span>
                    ))}
                  </div>
                  {/* Indikator periode aktif: cara cepat kembali ke rekap tahunan */}
                  {selectedMonth !== null && (
                    <div className="mt-3 flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Periode aktif:</span>
                      <span className="font-semibold text-primary-300">
                        {MONTHS_LONG_ID[selectedMonth]} {activeYear}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedMonth(null)}
                        className="inline-flex items-center min-h-[32px] px-2.5 rounded-lg bg-slate-900/70 border border-slate-700 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      >
                        Kembali ke Tahun {activeYear}
                      </button>
                    </div>
                  )}

                  {/* Ringkasan tahun: bandingkan total antar tahun sekali pandang */}
                  <div className="mt-6 pt-4 border-t border-slate-700/70">
                    <h4 className="text-xs font-bold text-slate-200">Total Permohonan per Tahun</h4>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {yearTotals.map((y) => (
                        <li
                          key={y.year}
                          className={`px-3 py-2 rounded-xl border ${
                            y.year === activeYear ? 'border-primary-600/60 bg-primary-950/30' : 'border-slate-700 bg-slate-900/60'
                          }`}
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-bold text-white font-mono">{y.year}</span>
                            <span className="text-[10px] text-slate-400">{y.total} permohonan</span>
                          </div>
                          <div
                            role="img"
                            aria-label={`Tahun ${y.year}: ${y.total} permohonan`}
                            className="h-1.5 w-24 rounded-full bg-slate-800 overflow-hidden mt-1.5"
                          >
                            <span
                              className="block h-full bg-primary-600 rounded-full"
                              style={{ width: `${(y.total / maxYearTotal) * 100}%` }}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </section>
            {/* Kolom utama: layanan paling sering dipakai */}
            <section
              aria-labelledby="stat-layanan"
              className="xl:col-span-7 bg-slate-800/80 border border-slate-700 rounded-2xl p-5 sm:p-6"
            >
              <h3 id="stat-layanan" className="text-sm font-bold text-white font-display">
                Layanan yang Paling Sering Digunakan Mahasiswa
              </h3>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                Periode: <span className="font-semibold text-slate-300">{periodLabel}</span>
                {' '}· diurutkan dari permohonan terbanyak, termasuk rincian status.
              </p>

              {serviceRows.length === 0 ? (
                <div className="py-12 flex flex-col items-center gap-2 text-center">
                  <BarChart3 className="w-7 h-7 text-slate-600" />
                  <p className="text-sm text-slate-400">Belum ada permohonan masuk untuk dianalisis.</p>
                </div>
              ) : (
                <ul className="space-y-5">
                  {serviceRows.map((row, idx) => {
                    const pct = maxService > 0 ? (row.total / maxService) * 100 : 0;
                    return (
                      <li key={row.name}>
                        <div className="flex items-baseline justify-between gap-3 mb-1.5">
                          <span className="text-xs font-semibold text-slate-200">
                            <span className="text-slate-400 font-mono mr-1.5">{String(idx + 1).padStart(2, '0')}</span>
                            {row.name}
                          </span>
                          <span className="text-xs font-bold text-white whitespace-nowrap">
                            {row.total} permohonan
                          </span>
                        </div>
                        {/* Bar multi-status: panjang segmen proporsional jumlah riil */}
                        <div
                          role="img"
                          aria-label={`${row.name}: ${row.total} permohonan`}
                          className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-900"
                        >
                          {STATUS_ORDER.map((s) =>
                            row.byStatus[s.key] > 0 ? (
                              <span
                                key={s.key}
                                className={`h-full ${s.bar}`}
                                style={{ width: `${(row.byStatus[s.key] / row.total) * 100}%` }}
                                title={`${s.label}: ${row.byStatus[s.key]}`}
                              />
                            ) : null
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5">
                          {STATUS_ORDER.map((s) =>
                            row.byStatus[s.key] > 0 ? (
                              <span key={s.key} className="text-[10px] text-slate-400">
                                <span className={`font-bold ${s.text}`}>{row.byStatus[s.key]}</span>{' '}
                                {s.label.toLowerCase()}
                              </span>
                            ) : null
                          )}
                        </div>
                        {/* Persentase dari total ditaruh di kanan label agar tidak menumpuk */}
                        <span className="sr-only">{pct.toFixed(0)}% dari layanan terpopuler</span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Legenda status, satu kali untuk seluruh grafik */}
              <div className="mt-6 pt-4 border-t border-slate-700/70 flex flex-wrap gap-x-4 gap-y-1.5">
                {STATUS_ORDER.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span className={`w-2 h-2 rounded-full ${s.bar}`} />
                    {s.label}
                  </span>
                ))}
              </div>
            </section>

            {/* Kolom samping: prodi pengguna layanan */}
            <section
              aria-labelledby="stat-prodi"
              className="xl:col-span-5 bg-slate-800/80 border border-slate-700 rounded-2xl p-5 sm:p-6"
            >
              <h3 id="stat-prodi" className="text-sm font-bold text-white font-display">
                Komposisi Program Studi
              </h3>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                Periode: <span className="font-semibold text-slate-300">{periodLabel}</span>
                {' '}· proporsi permohonan dari tiap program studi.
              </p>

              {programSlices.length === 0 ? (
                <div className="py-12 flex flex-col items-center gap-2 text-center">
                  <BarChart3 className="w-7 h-7 text-slate-600" />
                  <p className="text-sm text-slate-400">Belum ada data program studi pada periode ini.</p>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  {/* Donat komposisi: proporsi (bagian-dari-keseluruhan) dibaca
                      lebih akurat daripada bar ranking untuk pertanyaan "prodi mana dominan". */}
                  <svg
                    viewBox="0 0 120 120"
                    className="w-40 h-40 flex-shrink-0"
                    role="img"
                    aria-label={`Komposisi prodi ${periodLabel}: ${programSlices
                      .map((s) => `${s.name} ${s.total} (${s.pct.toFixed(0)}%)`)
                      .join(', ')}`}
                  >
                    {donutSegments.map((seg) => (
                      <path
                        key={`${seg.slice.name}-${seg.slice.degree}`}
                        d={seg.path}
                        fill={seg.color}
                        stroke="#1e293b"
                        strokeWidth="1"
                      >
                        <title>{`${seg.slice.name} (${seg.slice.degree}): ${seg.slice.total} permohonan, ${seg.slice.pct.toFixed(0)}%`}</title>
                      </path>
                    ))}
                    <circle cx="60" cy="60" r="30" fill="#1e293b" />
                    <text x="60" y="56" textAnchor="middle" className="fill-white" fontSize="16" fontWeight="700">
                      {programSlices.reduce((sum, s) => sum + s.total, 0)}
                    </text>
                    <text x="60" y="70" textAnchor="middle" className="fill-slate-400" fontSize="8">
                      permohonan
                    </text>
                  </svg>

                  {/* Legenda: nilai + persentase, warna = segmen donat */}
                  <ul className="flex-1 min-w-0 space-y-2 w-full">
                    {programSlices.map((s, i) => (
                      <li key={`${s.name}-${s.degree}`} className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                          style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                        />
                        <span className="text-xs text-slate-200 truncate flex-1 min-w-0" title={s.name}>
                          {s.name} <span className="text-slate-400">({s.degree})</span>
                        </span>
                        <span className="text-xs font-bold text-white whitespace-nowrap">{s.total}</span>
                        <span className="text-[10px] text-slate-400 font-mono w-10 text-right">
                          {s.pct.toFixed(0)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="mt-5 pt-4 border-t border-slate-700/70 text-[10px] text-slate-400 flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-emerald-500/70" />
                Semua angka dihitung langsung dari data permohonan di database, bukan contoh atau perkiraan.
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
