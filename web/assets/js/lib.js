// Logika murni: tanpa DOM, tanpa jaringan. Dipakai halaman dan diuji di tests/.

export const TERAPI = [
  ['wicara', 'Terapi wicara'],
  ['okupasi', 'Okupasi'],
  ['fisio', 'Fisioterapi'],
  ['si', 'Sensori integrasi'],
  ['aba', 'Perilaku (ABA)'],
  ['psikolog', 'Psikolog anak'],
  ['remedial', 'Remedial / belajar']
];

export const PEMBIAYAAN = [
  ['bpjs', 'BPJS Kesehatan'],
  ['asuransi', 'Asuransi swasta'],
  ['mandiri', 'Bayar sendiri'],
  ['subsidi', 'Subsidi / yayasan']
];

/** Semua tempat menerima bayar sendiri, jadi opsi ini tidak dipakai sebagai filter. */
export const PEMBIAYAAN_FILTER = PEMBIAYAAN.filter(([k]) => k !== 'mandiri');

/** Pastikan 'mandiri' selalu ada, di urutan terakhir. */
export const withMandiri = (list) => [...(list || []).filter((k) => k !== 'mandiri'), 'mandiri'];

export const HARGA = [
  ['', 'Semua harga', 0, Infinity],
  ['low', '≤ Rp150rb', 0, 150000],
  ['mid', 'Rp150–300rb', 150000, 300000],
  ['high', '> Rp300rb', 300001, Infinity]
];

export const JARAK = [2, 5, 10, 25];

export const JENIS = {
  klinik: 'Klinik',
  praktik_mandiri: 'Praktik mandiri',
  yayasan: 'Yayasan',
  rumah_sakit: 'Rumah sakit'
};

export const PROFESI = {
  terapis_wicara: 'Terapis wicara',
  okupasi_terapis: 'Okupasi terapis',
  fisioterapis: 'Fisioterapis',
  psikolog_klinis: 'Psikolog klinis'
};

export const label = (list, key) => (list.find(([k]) => k === key) || [key, key])[1];

/** Jarak dua titik dalam km (rumus haversine). */
export function distanceKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * filters: { q, terapi[], pembiayaan[], harga, baru (bool), jarak (km|null) }
 * origin: { lat, lng } | null
 */
/** Data lama tanpa field ini dianggap terverifikasi. */
export const isVerified = (p) => p.terverifikasi !== false;

export function filterPlaces(places, filters, origin = null) {
  const f = { terapi: [], pembiayaan: [], ...filters };
  const band = HARGA.find(([k]) => k === (f.harga || '')) || HARGA[0];
  const words = fold(f.q).split(/[\s,]+/).filter(Boolean);

  return places
    .map((p) => ({ ...p, km: distanceKm(origin, p) }))
    .filter((p) => {
      if (words.length) {
        const hay = fold([p.nama, p.alamat, p.kota].join(' '));
        if (!words.every((w) => hay.includes(w))) return false;
      }
      if (f.terapi.length && !f.terapi.some((t) => p.terapi.includes(t))) return false;
      if (f.pembiayaan.length && !f.pembiayaan.some((t) => p.pembiayaan.includes(t))) return false;
      if (f.harga && (p.harga_min == null || p.harga_max == null)) return false;
      if (p.harga_max != null && p.harga_min != null && (p.harga_max < band[2] || p.harga_min > band[3])) return false;
      if (f.verif && !isVerified(p)) return false;
      if (f.baru && p.penerimaan !== 'ya') return false;
      if (origin && f.jarak && (p.km == null || p.km > f.jarak)) return false;
      return true;
    });
}

export function sortPlaces(places, by) {
  const out = places.slice();
  const nullsLast = (a, b) => (a == null) - (b == null) || (a ?? 0) - (b ?? 0);
  if (by === 'harga') out.sort((a, b) => nullsLast(a.harga_min, b.harga_min));
  else if (by === 'skor') {
    const avg = (p) => (p.skor?.count ? p.skor.avg : null);
    out.sort((a, b) => nullsLast(avg(a) == null ? null : -avg(a), avg(b) == null ? null : -avg(b)));
  }
  else if (by === 'jarak') out.sort((a, b) => nullsLast(a.km, b.km));
  else out.sort((a, b) => isVerified(b) - isVerified(a) || a.nama.localeCompare(b.nama, 'id'));
  return out;
}

/** 225000 → "Rp225rb", 1500000 → "Rp1,5jt" */
export function rupiahShort(n) {
  if (n == null) return '';
  if (n === 0) return 'Rp0';
  if (n >= 1000000) return 'Rp' + String(Math.round(n / 100000) / 10).replace('.', ',') + 'jt';
  return 'Rp' + Math.round(n / 1000) + 'rb';
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Bulan yang masih berlaku untuk laporan harga: bulan ini dan n-1 bulan sebelumnya. */
export function recentMonths(now = new Date(), n = 3) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { value: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: BULAN[d.getMonth()] + ' ' + d.getFullYear() };
  });
}

/** '2026-12' menjadi 'Des 2026'. */
export function monthShort(v) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(v || ''));
  return m ? BULAN[Number(m[2]) - 1].slice(0, 3) + ' ' + m[1] : '';
}

export function priceText(min, max) {
  if (min == null && max == null) return 'Harga belum diisi';
  if (min === max || max == null) return rupiahShort(min);
  if (min === 0) return 'Rp0–' + rupiahShort(max).slice(2);
  const a = rupiahShort(min), b = rupiahShort(max);
  return a.endsWith('rb') && b.endsWith('rb') ? a.slice(0, -2) + '–' + b.slice(2) : a + '–' + b.slice(2);
}

export function kmText(km) {
  if (km == null) return '';
  return (km < 10 ? km.toFixed(1) : String(Math.round(km))).replace('.', ',') + ' km';
}

export function daysAgo(iso, now = new Date()) {
  if (!iso) return null;
  const t = new Date(iso);
  if (isNaN(t)) return null;
  const start = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((start(now) - start(t)) / 86400000));
}

export function agoText(days) {
  if (days == null) return 'belum pernah dicek';
  if (days === 0) return 'dicek hari ini';
  if (days === 1) return 'dicek kemarin';
  return 'dicek ' + days + ' hari lalu';
}

/** Status penerimaan pasien baru. Lebih dari 30 hari tanpa dicek dianggap usang. */
export function statusOf(place, now = new Date()) {
  if (!place.penerimaan) return { tone: 'stale', text: 'Status penerimaan belum diketahui' };
  const days = daysAgo(place.penerimaan_dicek, now);
  if (days == null || days > 30) {
    return { tone: 'stale', text: 'Status belum diperbarui' + (days ? ' ' + days + ' hari' : '') };
  }
  const base = { ya: ['ok', 'Menerima pasien baru'], tunggu: ['wait', 'Daftar tunggu'], tidak: ['full', 'Tidak menerima pasien baru'] }[place.penerimaan]
    || ['stale', 'Status tidak diketahui'];
  return { tone: base[0], text: base[1] + ' · ' + agoText(days) };
}

export function ratingText(skor) {
  if (!skor || !skor.count) return 'Belum ada skor';
  return String(skor.avg.toFixed(1)).replace('.', ',') + ' / 5 · ' + skor.count + ' skor';
}

/** "0812-3456 7890" → "6281234567890" */
export function normalizePhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  return d;
}

export function waLink(phone, text) {
  const d = normalizePhone(phone);
  return d ? 'https://wa.me/' + d + '?text=' + encodeURIComponent(text) : null;
}

/** Filter ⇄ query string, supaya hasil pencarian bisa dibagikan. */
export function filtersToQuery(f) {
  const q = new URLSearchParams();
  if (f.q) q.set('q', f.q);
  if (f.hal > 1) q.set('hal', String(f.hal));
  if (f.terapi?.length) q.set('terapi', f.terapi.join(','));
  if (f.pembiayaan?.length) q.set('biaya', f.pembiayaan.join(','));
  if (f.harga) q.set('harga', f.harga);
  if (f.baru) q.set('baru', '1');
  if (f.verif) q.set('verif', '1');
  if (f.jarak) q.set('jarak', String(f.jarak));
  if (f.urut && f.urut !== 'nama') q.set('urut', f.urut);
  return q.toString();
}

export function queryToFilters(search) {
  const q = new URLSearchParams(search);
  const list = (k, allowed) => (q.get(k) || '').split(',').filter((x) => allowed.some(([a]) => a === x));
  const jarak = Number(q.get('jarak'));
  const harga = q.get('harga') || '';
  return {
    q: (q.get('q') || '').slice(0, 80),
    terapi: list('terapi', TERAPI),
    pembiayaan: list('biaya', PEMBIAYAAN),
    harga: HARGA.some(([k]) => k === harga) ? harga : '',
    baru: q.get('baru') === '1',
    verif: q.get('verif') === '1',
    jarak: JARAK.includes(jarak) ? jarak : null,
    urut: ['nama', 'jarak', 'harga', 'skor'].includes(q.get('urut')) ? q.get('urut') : 'nama',
    hal: Math.max(1, Math.min(999, Math.floor(Number(q.get('hal'))) || 1))
  };
}

/** Validasi form pendaftaran di sisi klien. Server memvalidasi ulang. */
export function validateRegistration(d) {
  const e = {};
  const need = (k, max, msg) => {
    const v = String(d[k] || '').trim();
    if (!v) e[k] = msg;
    else if (v.length > max) e[k] = 'Maksimal ' + max + ' karakter.';
  };
  need('nama', 120, 'Isi nama tempat praktik.');
  need('alamat', 300, 'Isi alamat lengkap.');
  need('kota', 80, 'Isi kecamatan dan kota.');
  if (!JENIS[d.jenis]) e.jenis = 'Pilih jenis tempat.';
  if (d.maps_url && !/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|www\.google\.com\/maps|maps\.google\.com)\//.test(d.maps_url)) {
    e.maps_url = 'Tempel link dari tombol Bagikan di Google Maps.';
  }
  if (!/^\d{9,15}$/.test(normalizePhone(d.wa))) e.wa = 'Nomor WhatsApp belum benar.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || ''))) e.email = 'Alamat email belum benar.';
  if (!d.terapi?.length) e.terapi = 'Pilih minimal satu jenis terapi.';
  if (!d.pembiayaan?.length) e.pembiayaan = 'Pilih minimal satu cara bayar.';
  const lo = Number(d.harga_min), hi = Number(d.harga_max);
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 0 || hi > 10000000) e.harga = 'Isi harga dalam rupiah, tanpa titik.';
  else if (lo > hi) e.harga = 'Harga terendah lebih besar dari harga tertinggi.';
  if (!['ya', 'tunggu', 'tidak'].includes(d.penerimaan)) e.penerimaan = 'Pilih status penerimaan.';
  if (!d.terapis?.length) e.terapis = 'Wajib minimal 1 terapis dengan STR.';
  (d.terapis || []).forEach((t, i) => {
    if (!String(t.nama || '').trim()) e['terapis.' + i + '.nama'] = 'Isi nama sesuai STR.';
    if (!PROFESI[t.profesi]) e['terapis.' + i + '.profesi'] = 'Pilih profesi.';
    if (!/^[A-Za-z0-9./\- ]{4,40}$/.test(String(t.no_str || '').trim())) e['terapis.' + i + '.no_str'] = 'Nomor STR belum benar.';
  });
  return e;
}

/** Nomor halaman yang ditampilkan: pertama, terakhir, dan dua di kiri-kanan halaman aktif. null = celah (…). */
export function pageNumbers(current, total) {
  const keep = new Set([1, total]);
  for (let i = current - 2; i <= current + 2; i++) if (i >= 1 && i <= total) keep.add(i);
  const out = [];
  [...keep].sort((a, b) => a - b).forEach((n, i, arr) => {
    if (i && n - arr[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}
