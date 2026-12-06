// Pemakaian:
//   npm install
//   node generate.js rekomendasi samples/rekomendasi.json out/rekomendasi.pdf
//   node generate.js --semua            -> PDF semua jenis dari folder samples/
//   node generate.js --html --semua     -> hanya tulis HTML (untuk cek cepat di browser)
const fs = require('fs');
const path = require('path');
const Handlebars = require('handlebars');
const cfg = require('./config');

const DIR = __dirname;
const JENIS = [
  'rekomendasi', 'aktif-studi',
  'permohonan-data-mk', 'permohonan-data-ta',
  'pengantar-magang', 'permohonan-magang',
  'pengantar-kp', 'permohonan-kp',
];

const baca = (f) => fs.readFileSync(path.join(DIR, 'templates', f), 'utf8');
const dataUri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

const hb = Handlebars.create();
hb.registerPartial('kop-id', baca('_kop-id.hbs'));
hb.registerPartial('kop-en', baca('_kop-en.hbs'));
hb.registerPartial('row', baca('_row.hbs'));
hb.registerPartial('ttd', baca('_ttd.hbs'));
hb.registerHelper('inc', (i) => i + 1);
hb.registerHelper('br', (s) => new hb.SafeString(hb.escapeExpression(s ?? '').replace(/\n/g, '<br>')));
hb.registerHelper('concat', (...a) => a.slice(0, -1).join(''));

const KATA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'];
const jumlahTeks = (n) => `${n} (${KATA[n] ?? n})`;

function siapkan(jenis, input) {
  const d = JSON.parse(JSON.stringify(input));
  d.pejabat = { ...cfg.pejabat, ...(d.pejabat || {}) };
  d.baseCss = baca('_base.css');
  d.logo = dataUri(path.join(DIR, 'assets', 'logo-itk.png'));

  const prodiPertama = (d.peserta && (Array.isArray(d.peserta) ? d.peserta[0] : d.peserta) || {}).prodi;
  if (['permohonan-magang', 'permohonan-kp'].includes(jenis)) {
    const j = cfg.jurusan[prodiPertama] || {};
    d.jurusanSurat = d.jurusanSurat || j.nama;
    d.jurusanSingkat = d.jurusanSingkat || j.singkat;
    if (!d.jurusanSurat) {
      throw new Error(`Prodi "${prodiPertama}" belum ada di config.js (jurusan). Tambahkan, atau kirim jurusanSurat & jurusanSingkat.`);
    }
  }
  if (Array.isArray(d.peserta)) {
    d.jumlahTeks = jumlahTeks(d.peserta.length);
    d.multi = d.peserta.length > 1;
    d.p1 = d.peserta[0];
  }
  if (jenis === 'permohonan-kp') d.lampiran = d.lampiran || '1 (satu) set proposal';
  if (jenis === 'aktif-studi') {
    const b = d.bahasa || 'both';
    d.showId = b === 'both' || b === 'id';
    d.showEn = b === 'both' || b === 'en';
    d.en = { nomor: d.nomor, tanggal: d.tanggal, kebutuhan: d.kebutuhan, periode: d.tahunAkademik,
             nama: d.peserta.nama, nim: d.peserta.nim, prodi: d.peserta.prodi, jurusan: d.peserta.jurusan, ...(d.en || {}) };
  }
  return d;
}

function buatHtml(jenis, data) {
  if (!JENIS.includes(jenis)) throw new Error(`Jenis surat tidak dikenal: ${jenis}. Pilihan: ${JENIS.join(', ')}`);
  return hb.compile(baca(`${jenis}.hbs`))(siapkan(jenis, data));
}

async function buatPdf(jenis, data, outPath, browser) {
  const html = buatHtml(jenis, data);
  const punyaSendiri = !browser;
  if (punyaSendiri) {
    const puppeteer = require('puppeteer');
    browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] }); // --no-sandbox: Docker/CI
  }
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMediaType('print');
    await page.pdf({
      path: outPath,
      preferCSSPageSize: true, // ukuran & margin dari CSS (@page A4, margin 0)
      printBackground: true,
      // jangan set format/margin/displayHeaderFooter di sini
    });
    await page.close();
  } finally {
    if (punyaSendiri) await browser.close();
  }
}

module.exports = { buatPdf, buatHtml, JENIS };

// ---------------- CLI ----------------
if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const htmlSaja = args.includes('--html');
    const semua = args.includes('--semua');
    const sisa = args.filter((a) => !a.startsWith('--'));
    fs.mkdirSync(path.join(DIR, 'out'), { recursive: true });
    const sample = (j) => JSON.parse(fs.readFileSync(path.join(DIR, 'samples', `${j}.json`), 'utf8'));

    const tugas = semua
      ? JENIS.map((j) => ({ jenis: j, data: sample(j), out: path.join(DIR, 'out', j) }))
      : [{ jenis: sisa[0], data: JSON.parse(fs.readFileSync(sisa[1], 'utf8')), out: (sisa[2] || `out/${sisa[0]}.pdf`).replace(/\.pdf$/, '') }];

    let browser;
    if (!htmlSaja) browser = await require('puppeteer').launch({ headless: true, args: ['--no-sandbox'] });
    try {
      for (const t of tugas) {
        if (htmlSaja) {
          fs.writeFileSync(`${t.out}.html`, buatHtml(t.jenis, t.data));
          console.log('HTML  ->', `${t.out}.html`);
        } else {
          await buatPdf(t.jenis, t.data, `${t.out}.pdf`, browser);
          console.log('PDF   ->', `${t.out}.pdf`);
        }
      }
    } finally {
      if (browser) await browser.close();
    }
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
