/**
 * Utilitas pengaturan posisi tanda tangan yang dipakai dua tempat:
 * - template surat (`lib/surat/templates/_ttd.hbs`) menulis nilai ini sebagai inline style
 * - editor di pratinjau dokumen membaca & menulisnya langsung ke elemen <img>
 *
 * Model ukuran (lihat `_base.css`), semua acuan memakai ukuran AREA tanda tangan:
 * - `widthPercent`  : lebar gambar relatif lebar area (%)
 * - `offsetXPercent`: geser titik tengah gambar relatif lebar area (%)
 * - `offsetYPercent`: geser dari garis bawah area, positif = turun (%)
 * Tinggi gambar selalu mengikuti rasio asli, jadi tanda tangan tidak gepeng.
 */

export interface TtdLayout {
  widthPercent: number;
  offsetXPercent: number;
  offsetYPercent: number;
}

export const BATAS_LEBAR = { min: 5, max: 150 } as const;
export const BATAS_GESER = { min: -200, max: 200 } as const;

/** Pengaturan awal untuk tanda tangan yang baru diunggah. */
export const DEFAULT_SIGNATURE_LAYOUT: TtdLayout = {
  widthPercent: 45,
  offsetXPercent: 0,
  offsetYPercent: 0,
};

export function jepit(nilai: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, nilai));
}

/** Menulis pengaturan ke elemen gambar surat. */
export function terapkanLayout(img: HTMLImageElement, layout: TtdLayout): void {
  img.style.width = `${layout.widthPercent}%`;
  img.style.left = `calc(50% + ${layout.offsetXPercent}%)`;
  img.style.bottom = `calc(0% - ${layout.offsetYPercent}%)`;
  img.dataset.ttdW = String(layout.widthPercent);
  img.dataset.ttdX = String(layout.offsetXPercent);
  img.dataset.ttdY = String(layout.offsetYPercent);
}

/**
 * Membaca pengaturan dari `data-*` yang ditulis template.
 *
 * Nilai tidak dibaca dari inline style karena browser menormalkan `calc()`
 * (`calc(50% + -18%)` menjadi `31%`), sehingga angka aslinya hilang.
 */
export function bacaLayout(img: HTMLImageElement): TtdLayout {
  const angka = (v: string | undefined, cadangan: number) => {
    const n = Number(v);
    return v !== undefined && Number.isFinite(n) ? n : cadangan;
  };

  return {
    widthPercent: angka(img.dataset.ttdW, 45),
    offsetXPercent: angka(img.dataset.ttdX, 0),
    offsetYPercent: angka(img.dataset.ttdY, 0),
  };
}
