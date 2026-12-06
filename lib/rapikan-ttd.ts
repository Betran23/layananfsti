/**
 * Memangkas tepi kosong (transparan atau putih) pada gambar tanda tangan.
 *
 * Tanda tangan hasil pindai/foto sering punya padding transparan besar, sehingga
 * gambar terlihat persegi padahal tinta tanda tangannya melebar. Setelah dipangkas,
 * lebar & tinggi gambar mengikuti tinta sebenarnya, jadi saat ditempel di surat
 * tidak gepeng dan tidak menutupi baris nama.
 *
 * Dijalankan di browser (canvas), tanpa dependensi tambahan.
 */
export async function rapikanTandaTangan(dataUrl: string): Promise<string> {
  const img = await muatGambar(dataUrl);
  const lebar = img.naturalWidth;
  const tinggi = img.naturalHeight;
  if (!lebar || !tinggi) return dataUrl;

  const kanvas = document.createElement('canvas');
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0);

  const { data } = ctx.getImageData(0, 0, lebar, tinggi);

  let minX = lebar;
  let minY = tinggi;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < tinggi; y++) {
    for (let x = 0; x < lebar; x++) {
      const i = (y * lebar + x) * 4;
      const alpha = data[i + 3];
      if (alpha < 8) continue; // transparan
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (luma >= 250) continue; // putih / hampir putih
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  // Tidak ada piksel tinta yang terdeteksi: biarkan apa adanya.
  if (maxX < 0 || maxY < 0) return dataUrl;

  // Beri sedikit ruang (1,5% sisi terpanjang) agar goresan tepi tidak terpotong.
  const sisiTerpanjang = Math.max(maxX - minX, maxY - minY);
  const margin = Math.round(sisiTerpanjang * 0.015);
  const kiri = Math.max(0, minX - margin);
  const atas = Math.max(0, minY - margin);
  const kanan = Math.min(lebar, maxX + 1 + margin);
  const bawah = Math.min(tinggi, maxY + 1 + margin);

  // Sudah rapat: tidak perlu dipotong ulang.
  if (kiri === 0 && atas === 0 && kanan === lebar && bawah === tinggi) return dataUrl;

  const hasil = document.createElement('canvas');
  hasil.width = kanan - kiri;
  hasil.height = bawah - atas;
  const ctxHasil = hasil.getContext('2d');
  if (!ctxHasil) return dataUrl;
  ctxHasil.drawImage(kanvas, kiri, atas, hasil.width, hasil.height, 0, 0, hasil.width, hasil.height);

  return hasil.toDataURL('image/png');
}

function muatGambar(src: string): Promise<HTMLImageElement> {
  const { promise, resolve, reject } = Promise.withResolvers<HTMLImageElement>();
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Gagal memuat gambar tanda tangan.'));
  img.src = src;
  return promise;
}
