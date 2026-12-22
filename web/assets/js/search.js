import { fetchPlaces, DEMO } from './api.js';
import { h, $, showDemoBanner } from './dom.js';
import {
  TERAPI, PEMBIAYAAN, PEMBIAYAAN_FILTER, HARGA, JARAK, JENIS, label, pageNumbers,
  filterPlaces, sortPlaces, isVerified, priceText, kmText, statusOf, ratingText, filtersToQuery, queryToFilters
} from './lib.js';

const state = { places: [], origin: null, f: queryToFilters(location.search) };
const PAGE = 20; // kartu per halaman

function syncUrl() {
  const qs = filtersToQuery(state.f);
  history.replaceState(null, '', qs ? '?' + qs : location.pathname);
}

function toggleIn(list, key) {
  return list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
}

function update(patch) {
  // Filter baru selalu mulai dari halaman 1; hanya pager yang mengubah halaman.
  state.f = { ...state.f, hal: 1, ...patch };
  syncUrl();
  render();
}

/* ---------- Filter ---------- */

function renderFilters() {
  const f = state.f;
  const others = (skip) => filterPlaces(state.places, { ...f, [skip]: [] }, state.origin);

  const countFor = (skip, key, field) => others(skip).filter((p) => p[field].includes(key)).length;

  $('#terapi').replaceChildren(...TERAPI.map(([k, l]) =>
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: f.terapi.includes(k), onchange: () => update({ terapi: toggleIn(f.terapi, k) }) }),
      h('span', {}, l), ' ',
      h('span', { class: 'count', 'aria-label': countFor('terapi', k, 'terapi') + ' tempat' }, String(countFor('terapi', k, 'terapi'))))));

  $('#pembiayaan').replaceChildren(...PEMBIAYAAN_FILTER.map(([k, l]) =>
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: f.pembiayaan.includes(k), onchange: () => update({ pembiayaan: toggleIn(f.pembiayaan, k) }) }),
      h('span', {}, l), ' ',
      h('span', { class: 'count', 'aria-label': countFor('pembiayaan', k, 'pembiayaan') + ' tempat' }, String(countFor('pembiayaan', k, 'pembiayaan'))))));

  $('#harga').replaceChildren(...HARGA.map(([k, l]) =>
    h('label', { class: 'check' },
      h('input', { type: 'radio', name: 'harga', checked: f.harga === k, onchange: () => update({ harga: k }) }),
      h('span', { class: 'mono small' }, l))));

  $('#jarak-set').hidden = !state.origin;
  $('#jarak').replaceChildren(...JARAK.map((km) =>
    h('button', { type: 'button', 'aria-pressed': String(f.jarak === km), onclick: () => update({ jarak: f.jarak === km ? null : km }) }, km + ' km')));

  $('#baru').checked = f.baru;
  $('#verif').checked = f.verif;
  $('#urut').value = f.urut;
  $('#q').value = f.q;

  const n = f.terapi.length + f.pembiayaan.length + (f.harga ? 1 : 0) + (f.baru ? 1 : 0) + (f.verif ? 1 : 0) + (f.jarak ? 1 : 0);
  $('#filter-count').textContent = n ? '(' + n + ' aktif)' : '';
}

function renderChips() {
  const f = state.f;
  const chips = [
    ...f.terapi.map((k) => [label(TERAPI, k), { terapi: f.terapi.filter((x) => x !== k) }]),
    ...f.pembiayaan.map((k) => [label(PEMBIAYAAN, k), { pembiayaan: f.pembiayaan.filter((x) => x !== k) }]),
    ...(f.harga ? [[label(HARGA, f.harga), { harga: '' }]] : []),
    ...(f.baru ? [['Menerima pasien baru', { baru: false }]] : []),
    ...(f.verif ? [['Hanya terverifikasi', { verif: false }]] : []),
    ...(f.jarak && state.origin ? [['≤ ' + f.jarak + ' km', { jarak: null }]] : []),
    ...(f.q ? [['“' + f.q + '”', { q: '' }]] : [])
  ];
  const x = () => h('span', { 'aria-hidden': 'true' }, '×');
  $('#chips').replaceChildren(
    ...chips.map(([text, patch]) => h('button', { type: 'button', class: 'chip', 'aria-label': 'Hapus filter ' + text, onclick: () => update(patch) }, text, x())),
    ...(chips.length ? [h('button', { type: 'button', class: 'link-btn small', onclick: resetAll }, 'Hapus semua')] : [])
  );
}

function resetAll() {
  update({ q: '', terapi: [], pembiayaan: [], harga: '', baru: false, verif: false, jarak: null });
}

/* ---------- Hasil ---------- */

const shield = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '14'); svg.setAttribute('height', '14'); svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M8 1.5 L13.5 3.5 V8 C13.5 11 11 13.3 8 14.5 C5 13.3 2.5 11 2.5 8 V3.5 Z', 'M5.5 8 L7.3 9.8 L10.5 6.3']) {
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p);
  }
  return svg;
};

function placeCard(p) {
  const url = 'tempat.html?id=' + encodeURIComponent(p.id);
  const st = statusOf(p);
  const meta = [JENIS[p.jenis] || p.jenis, p.kota, p.km != null ? kmText(p.km) : null].filter(Boolean).join(' · ');
  return h('article', { class: 'place' },
    h('div', { class: 'place-main' },
      h('h2', {}, h('a', { href: url }, p.nama)),
      h('p', { class: 'small muted' }, meta, ' · ', h('span', { class: 'mono nowrap' }, ratingText(p.skor))),
      isVerified(p)
        ? h('p', { class: 'verified' }, shield(), h('span', {}, h('strong', {}, 'Terverifikasi'), p.verifikasi === 'rs' ? ' · RS terdaftar di Kemenkes' : p.verifikasi === 'klinik' ? ' · Klinik terdaftar di Kemenkes' : ' · STR ' + p.terapis.length + ' terapis dicek'))
        : h('p', { class: 'unverified' }, h('strong', {}, 'Belum diverifikasi'), ' · data dari sumber publik'),
      p.terapi.length ? h('p', {}, p.terapi.map((k) => label(TERAPI, k)).join(' · ')) : null,
      !p.pembiayaan.length ? null : h('p', { class: 'tiny muted' }, 'Pembiayaan: ' + p.pembiayaan.map((k) => label(PEMBIAYAAN, k)).join(', '))),
    h('div', { class: 'place-side' },
      h('p', { class: 'price' }, priceText(p.harga_min, p.harga_max)),
      p.harga_min != null ? h('p', { class: 'tiny muted' }, 'per sesi') : null,
      h('p', { class: 'status ' + st.tone }, st.text),
      h('a', { class: 'btn btn-primary', href: url }, 'Lihat & hubungi')));
}

function render() {
  renderFilters();
  renderChips();
  const list = sortPlaces(filterPlaces(state.places, state.f, state.origin), state.f.urut);
  $('#hasil-judul').textContent = list.length + ' tempat' + (state.f.q ? ' untuk “' + state.f.q + '”' : '');
  if (!list.length) {
    $('#list').replaceChildren(h('div', { class: 'state' },
      h('p', { class: 'small' }, h('strong', {}, 'Belum ada tempat yang cocok dengan semua filter.')),
      h('p', { class: 'small muted' }, 'Coba lepas filter harga atau jarak dulu.'),
      h('button', { type: 'button', class: 'btn', onclick: resetAll }, 'Hapus semua filter')));
    return;
  }
  const pages = Math.ceil(list.length / PAGE);
  const hal = Math.min(state.f.hal, pages);
  $('#list').replaceChildren(...list.slice((hal - 1) * PAGE, hal * PAGE).map(placeCard), pager(hal, pages, list.length));
}

function goPage(n) {
  update({ hal: n });
  const top = $('#hasil');
  top.scrollIntoView({ block: 'start' });
  top.focus({ preventScroll: true });
}

function pager(hal, pages, total) {
  if (pages < 2) return '';
  const from = (hal - 1) * PAGE + 1, to = Math.min(hal * PAGE, total);
  const btn = (n, text, extra = {}) => h('button', { type: 'button', class: 'page-btn', onclick: () => goPage(n), ...extra }, text);
  return h('nav', { class: 'pager', 'aria-label': 'Halaman hasil' },
    h('p', { class: 'tiny muted' }, from + '–' + to + ' dari ' + total + ' tempat'),
    h('div', { class: 'pages' },
      btn(hal - 1, '‹ Sebelumnya', { disabled: hal === 1, class: 'page-btn page-step' }),
      ...pageNumbers(hal, pages).map((n) => n === null
        ? h('span', { class: 'page-gap', 'aria-hidden': 'true' }, '…')
        : btn(n, String(n), n === hal ? { 'aria-current': 'page', class: 'page-btn is-current' } : { 'aria-label': 'Halaman ' + n })),
      btn(hal + 1, 'Berikutnya ›', { disabled: hal === pages, class: 'page-btn page-step' })));
}

/* ---------- Lokasi ---------- */

function locate() {
  const msg = $('#locate-msg');
  if (!('geolocation' in navigator)) { msg.textContent = 'Browser ini tidak mendukung lokasi.'; return; }
  msg.textContent = 'Mencari lokasimu…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      msg.textContent = 'Diurutkan dari yang terdekat. Tempat yang belum punya titik lokasi ada di akhir. Lokasimu tidak disimpan atau dikirim.';
      update({ urut: 'jarak' });
    },
    () => { msg.textContent = 'Lokasi tidak bisa dipakai. Ketik kecamatan atau kota saja.'; },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
  );
}

/* ---------- Mulai ---------- */

async function init() {
  showDemoBanner(DEMO);
  const details = $('#filters');
  const mq = matchMedia('(min-width: 900px)');
  const syncDetails = () => { details.open = mq.matches; };
  syncDetails();
  mq.addEventListener('change', syncDetails);

  $('#search-form').addEventListener('submit', (e) => { e.preventDefault();
    // Mencari nama kota berarti mencari di tempat lain: lepaskan filter jarak dari lokasi sekarang.
    const q = $('#q').value.trim().slice(0, 80);
    update(q ? { q, jarak: null } : { q });
  });
  $('#locate').addEventListener('click', locate);
  $('#baru').addEventListener('change', (e) => update({ baru: e.target.checked }));
  $('#verif').addEventListener('change', (e) => update({ verif: e.target.checked }));
  $('#urut').addEventListener('change', (e) => update({ urut: e.target.value }));

  try {
    state.places = await fetchPlaces();
    render();
  } catch (err) {
    console.error(err);
    $('#hasil-judul').textContent = 'Data belum bisa dimuat';
    $('#list').replaceChildren(h('div', { class: 'state' },
      h('p', { class: 'small muted' }, 'Periksa koneksi, lalu coba lagi.'),
      h('button', { type: 'button', class: 'btn', onclick: () => location.reload() }, 'Muat ulang')));
  }
}

init();
