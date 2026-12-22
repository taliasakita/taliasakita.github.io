import { CONTACT_EMAIL } from './config.js';
import { fetchPlaces, forgetPlaces, post, deviceId, DEMO } from './api.js';
import { h, $, safeUrl, showDemoBanner } from './dom.js';
import { TERAPI, PEMBIAYAAN, JENIS, PROFESI, label, priceText, statusOf, ratingText, waLink, daysAgo, normalizePhone, isVerified, recentMonths, monthShort } from './lib.js';

const id = new URLSearchParams(location.search).get('id') || '';
const SCORES_KEY = 'taliasa:scores';

function myScores() {
  try { return JSON.parse(localStorage.getItem(SCORES_KEY) || '{}'); } catch { return {}; }
}

function messageFor(p, topic) {
  const intro = 'Halo, saya menemukan ' + p.nama + ' di taliasa. ';
  return {
    asesmen: intro + 'Anak saya usia [USIA]. Apakah masih menerima pasien baru, dan kapan jadwal asesmen awal yang tersedia?',
    terapi: intro + 'Anak saya usia [USIA] dan butuh ' + (label(TERAPI, p.terapi[0]) || 'terapi').toLowerCase() + '. Apakah masih ada kuota setelah asesmen?',
    biaya: intro + 'Berapa biaya asesmen dan terapi' + (p.pembiayaan.some((k) => k !== 'mandiri') ? ', dan apakah bisa memakai ' + label(PEMBIAYAAN, p.pembiayaan.find((k) => k !== 'mandiri')).toLowerCase() : '') + '?'
  }[topic];
}

function contactPanel(p) {
  if (!waLink(p.wa, 'x')) return phonePanel(p);
  const topics = [['asesmen', 'Jadwal asesmen'], ['terapi', 'Kuota terapi'], ['biaya', 'Biaya']];
  let topic = 'asesmen';
  const msg = h('p', { class: 'message', id: 'pesan' });
  const wa = h('a', { class: 'btn btn-primary', target: '_blank', rel: 'noopener' }, 'Chat lewat WhatsApp');
  const buttons = topics.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === topic), onclick: () => { topic = k; sync(); } }, l));

  function sync() {
    const text = messageFor(p, topic);
    msg.textContent = text;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(topics[i][0] === topic)));
    const link = waLink(p.wa, text);
    if (DEMO || !link) {
      wa.removeAttribute('href');
      wa.setAttribute('aria-disabled', 'true');
    } else {
      wa.href = link;
    }
  }
  sync();

  return h('aside', { class: 'contact', 'aria-labelledby': 'kontak-judul' },
    h('h2', { id: 'kontak-judul' }, 'Hubungi tempat ini'),
    h('fieldset', {}, h('legend', { class: 'small', style: null }, h('strong', {}, 'Mau tanya soal')), h('div', { class: 'topics' }, buttons)),
    h('div', {}, h('p', { class: 'small mt6' }, h('strong', {}, 'Pesan yang akan terisi')), msg,
      h('p', { class: 'tiny muted mt6' }, 'Ganti [USIA] dan ubah pesannya di WhatsApp sebelum dikirim.')),
    wa,
    h('p', { class: 'tiny muted' }, 'Kamu bicara langsung dengan tempat terapi. taliasa tidak ikut dalam percakapan dan tidak memungut biaya.'));
}

/** Tempat tanpa WhatsApp: telepon dan situs resmi saja. */
function phonePanel(p) {
  const tel = normalizePhone(p.telepon);
  const site = safeUrl(p.website);
  const telText = String(p.telepon || '').trim();
  return h('aside', { class: 'contact', 'aria-labelledby': 'kontak-judul' },
    h('h2', { id: 'kontak-judul' }, 'Hubungi tempat ini'),
    h('p', { class: 'small' }, 'Tanyakan apakah masih menerima pasien baru dan kapan jadwal asesmen awal.'),
    tel ? h('a', DEMO ? { class: 'btn btn-primary', 'aria-disabled': 'true' } : { class: 'btn btn-primary', href: 'tel:+' + tel }, 'Telepon ' + telText) : null,
    site ? h('a', { class: 'btn', href: site, target: '_blank', rel: 'noopener' }, 'Buka situs resmi') : null,
    !tel && !site ? h('p', { class: 'small muted' }, 'Kontak belum tersedia. Cari nama tempat ini di Google Maps untuk nomor terbaru.') : null,
    h('p', { class: 'tiny muted' }, 'Kamu bicara langsung dengan tempat terapi. taliasa tidak ikut dalam percakapan dan tidak memungut biaya.'));
}

function unverifiedBlock(p) {
  const links = (p.sumber_url || []).map(safeUrl).filter(Boolean);
  return h('section', { class: 'notice', 'aria-labelledby': 'verif-judul' },
    h('p', { id: 'verif-judul' }, h('strong', {}, 'Belum diverifikasi.'),
      ' Data ini dikumpulkan dari sumber publik dan belum dicek oleh taliasa. STR terapisnya belum dicek. Pastikan jenis terapi, harga, dan jadwal langsung ke tempatnya.'),
    links.length ? h('p', { class: 'small' }, 'Sumber: ', ...links.flatMap((u, i) => [i ? ', ' : '', h('a', { href: u, target: '_blank', rel: 'noopener nofollow' }, new URL(u).hostname.replace(/^www\./, ''))])) : null,
    h('p', { class: 'small' }, 'Pemilik atau pengelola tempat ini? ', h('a', { href: 'daftar.html?klaim=' + encodeURIComponent(p.id) }, 'Daftarkan dan verifikasi'), ' agar datanya benar dan terapisnya tercantum.',
      CONTACT_EMAIL ? [' Ingin data ini dihapus? ', h('a', { href: 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('Hapus data ' + p.id) }, 'Kirim permintaan'), '.'] : null));
}

function rsBlock(p) {
  const links = (p.sumber_url || []).map(safeUrl).filter(Boolean);
  const rs = p.verifikasi === 'rs';
  return h('section', { class: 'notice', 'aria-labelledby': 'verif-judul' },
    h('p', { id: 'verif-judul' }, h('strong', {}, rs ? 'Rumah sakit terdaftar di Kemenkes.' : 'Klinik terdaftar di Kemenkes.'),
      rs
        ? ' taliasa mencocokkan rumah sakit ini dengan data rumah sakit Kementerian Kesehatan. Tenaga kesehatan di rumah sakit wajib memiliki STR dan SIP, tetapi STR tiap terapis tidak kami cek satu per satu. Pastikan layanan terapi anak, harga, dan jadwal langsung ke rumah sakit.'
        : ' taliasa mencocokkan klinik ini dengan daftar klinik berizin Kementerian Kesehatan. Tenaga kesehatan di klinik wajib memiliki STR dan SIP, tetapi STR tiap terapis tidak kami cek satu per satu. Pastikan layanan terapi anak, harga, dan jadwal langsung ke klinik.'),
    p.jenis === 'rumah_sakit' && !(p.terapi || []).length
      ? h('p', { class: 'small' }, 'Layanan terapinya belum tercatat di taliasa. Rumah sakit umum biasanya punya poli rehabilitasi medik (fisioterapi, terapi okupasi, terapi wicara), tetapi tidak selalu menerima anak. Tanyakan ke bagian pendaftaran atau poli rehabilitasi medik.')
      : null,
    links.length ? h('p', { class: 'small' }, 'Sumber: ', ...links.flatMap((u, i) => [i ? ', ' : '', h('a', { href: u, target: '_blank', rel: 'noopener nofollow' }, new URL(u).hostname.replace(/^www\./, ''))])) : null);
}

function ratingBlock(p) {
  const s = p.skor || { count: 0, dist: [0, 0, 0, 0, 0] };
  const max = Math.max(1, ...s.dist);
  const bars = [5, 4, 3, 2, 1].map((n) => {
    const fill = h('div', { class: 'bar-fill' });
    fill.style.width = Math.round((s.dist[n - 1] / max) * 100) + '%';
    return h('div', { class: 'bar' }, h('span', {}, String(n)), h('div', { class: 'bar-track' }, fill), h('span', {}, String(s.dist[n - 1])));
  });

  const mine = myScores()[p.id] || null;
  const note = h('p', { class: 'tiny muted', role: 'status', 'aria-live': 'polite' },
    mine ? 'Skor kamu: ' + mine + '. Bisa diubah kapan saja dari perangkat ini.' : 'Cukup pilih angka. Tanpa ulasan tertulis, satu skor per perangkat.');
  const picks = [1, 2, 3, 4, 5].map((n) => h('button', {
    type: 'button', 'aria-pressed': String(mine === n), 'aria-label': 'Skor ' + n + ' dari 5',
    onclick: () => send(n)
  }, String(n)));

  async function send(n) {
    picks.forEach((b) => { b.disabled = true; });
    note.textContent = 'Mengirim…';
    try {
      const res = await post('score', { klinik_id: p.id, skor: n, perangkat: deviceId() });
      if (!res.ok) throw new Error(res.error);
      const all = myScores(); all[p.id] = n;
      localStorage.setItem(SCORES_KEY, JSON.stringify(all));
      forgetPlaces();
      picks.forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === n)));
      note.textContent = 'Terima kasih. Skor kamu: ' + n + '. Rata-rata diperbarui dalam beberapa menit.';
    } catch (err) {
      note.textContent = err.message === 'rate_limited' ? 'Terlalu sering. Coba lagi nanti.' : 'Skor belum terkirim. Coba lagi.';
    } finally {
      picks.forEach((b) => { b.disabled = false; });
    }
  }

  return h('section', { class: 'rating', 'aria-labelledby': 'skor-judul' },
    h('div', {},
      h('h2', { class: 'eyebrow', id: 'skor-judul' }, 'Skor dari orang tua'),
      s.count
        ? h('p', { class: 'big-score' }, h('span', { class: 'mono' }, String(s.avg.toFixed(1)).replace('.', ',')), h('span', { class: 'small muted' }, 'dari 5 · ' + s.count + ' skor'))
        : h('p', { class: 'small muted' }, 'Belum ada skor.'),
      s.count ? h('div', { class: 'bars', 'aria-hidden': 'true' }, bars) : null),
    h('fieldset', {},
      h('legend', { class: 'small' }, h('strong', {}, 'Pernah terapi di sini? Beri skor')),
      h('div', { class: 'score-pick mt6' }, picks),
      h('p', { class: 'tiny muted score-ends mt6' }, h('span', {}, 'Sangat kecewa'), h('span', {}, 'Sangat puas')),
      note));
}

/** Kisaran harga dari laporan orang tua, per terapi. */
function laporanHarga(p) {
  const list = p.harga_laporan || [];
  if (!list.length) return null;
  return h('dd', {}, h('ul', { class: 'plain' }, list.map((x) =>
    h('li', {}, h('span', { class: 'mono' }, priceText(x.min, x.max)), ' · ' + label(TERAPI, x.terapi),
      h('span', { class: 'tiny muted' }, ' · ' + x.laporan + ' laporan, terakhir ' + monthShort(x.bulan))))));
}

/** Form laporan: hanya pilihan dan angka, tanpa teks bebas. Masuk antrean, tidak langsung mengubah data. */
function reportBlock(p) {
  const terapiOpts = (p.terapi.length ? p.terapi : TERAPI.map(([k]) => k));
  const kind = h('select', { name: 'jenis' },
    h('option', { value: 'harga' }, 'Harga per sesi'),
    h('option', { value: 'tidak_ada' }, 'Terapi ini tidak ada di sini'),
    h('option', { value: 'tutup' }, 'Tempat ini sudah tutup'));
  const terapi = h('select', { name: 'terapi' }, terapiOpts.map((k) => h('option', { value: k }, label(TERAPI, k))));
  const harga = h('input', { name: 'harga', type: 'number', inputmode: 'numeric', min: '10000', max: '2000000', step: '1000', placeholder: '140000', required: '' });
  const bulan = h('select', { name: 'bulan' }, recentMonths().map((m) => h('option', { value: m.value }, m.label)));
  const bayar = h('select', { name: 'pembiayaan' }, ['mandiri', 'bpjs', 'asuransi'].map((k) => h('option', { value: k }, label(PEMBIAYAAN, k))));
  const fTerapi = h('label', { class: 'field' }, 'Jenis terapi', terapi);
  const fHarga = h('label', { class: 'field' }, 'Harga per sesi (Rp)', h('span', { class: 'hint' }, 'Angka saja, tanpa titik. Contoh: 140000'), harga);
  const fBulan = h('label', { class: 'field' }, 'Kapan', bulan);
  const fBayar = h('label', { class: 'field' }, 'Cara bayar', bayar);
  const note = h('p', { class: 'tiny muted', role: 'status', 'aria-live': 'polite' }, 'Tanpa nama atau kontak. Harga tampil setelah ada laporan serupa dari orang tua lain atau dicek tim taliasa.');
  const submit = h('button', { class: 'btn', type: 'submit' }, 'Kirim laporan');

  function sync() {
    const k = kind.value;
    fTerapi.hidden = k === 'tutup';
    [fHarga, fBulan, fBayar].forEach((el) => { el.hidden = k !== 'harga'; });
    harga.required = k === 'harga';
  }
  kind.addEventListener('change', sync);
  sync();

  const form = h('form', { class: 'report', novalidate: '' }, h('label', { class: 'field' }, 'Yang ingin dilaporkan', kind), fTerapi, fHarga, fBulan, fBayar, submit, note);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const k = kind.value;
    const payload = { klinik_id: p.id, jenis: k, perangkat: deviceId() };
    if (k !== 'tutup') payload.terapi = terapi.value;
    if (k === 'harga') {
      const n = Number(String(harga.value).replace(/\D/g, ''));
      if (!Number.isInteger(n) || n < 10000 || n > 2000000) { note.textContent = 'Isi harga antara Rp10.000 dan Rp2.000.000.'; harga.focus(); return; }
      Object.assign(payload, { harga: n, bulan: bulan.value, pembiayaan: bayar.value });
    }
    submit.disabled = true;
    note.textContent = 'Mengirim…';
    try {
      const res = await post('report', payload);
      if (!res.ok) throw new Error(res.error);
      forgetPlaces();
      note.textContent = 'Terima kasih. Laporanmu masuk antrean' + (res.updated ? ' dan menggantikan laporanmu sebelumnya' : '') + '.';
      if (k === 'harga') harga.value = '';
    } catch (err) {
      note.textContent = err.message === 'rate_limited' ? 'Terlalu sering. Coba lagi nanti.' : err.message === 'invalid' ? 'Isian belum sesuai. Periksa lagi.' : 'Laporan belum terkirim. Coba lagi.';
    } finally {
      submit.disabled = false;
    }
  });

  form.hidden = true;
  const toggle = h('button', { class: 'btn btn-asa', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'lapor-form' }, 'Bagikan harga');
  form.id = 'lapor-form';
  function open(show = true) {
    form.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    toggle.hidden = show;
    if (show) { section.scrollIntoView({ behavior: 'smooth', block: 'start' }); (kind.value === 'harga' ? harga : kind).focus({ preventScroll: true }); }
  }
  toggle.addEventListener('click', () => open(true));

  const known = (p.harga_laporan || []).length || p.harga_min != null;
  const section = h('section', { class: 'report-cta', 'aria-labelledby': 'lapor-judul' },
    h('h2', { id: 'lapor-judul' }, 'Pernah terapi di sini?'),
    h('p', {}, known
      ? 'Bagikan harga per sesi yang kamu bayar supaya kisarannya tetap terbaru untuk orang tua lain.'
      : 'Harga di tempat ini belum diketahui. Bagikan harga per sesi yang kamu bayar, supaya orang tua lain tahu kisaran biayanya sebelum menghubungi.'),
    h('p', { class: 'tiny muted' }, 'Tanpa nama atau kontak. Kurang dari satu menit.'),
    toggle, form);
  section.open = open;
  return section;
}

function render(p) {
  document.title = p.nama + ' · taliasa';
  const st = statusOf(p);
  const maps = safeUrl(p.maps_url);
  const verifiedDays = daysAgo(p.diverifikasi_pada);
  const verified = p.diverifikasi_pada ? new Date(p.diverifikasi_pada).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  const report = reportBlock(p);
  const main = h('div', { class: 'detail-main' },
    h('div', {},
      h('p', { class: 'small muted' }, [JENIS[p.jenis] || p.jenis, p.kota].filter(Boolean).join(' · ')),
      h('h1', {}, p.nama),
      h('p', { class: 'small muted mt6' }, p.alamat, maps ? ' · ' : '', maps ? h('a', { href: maps, target: '_blank', rel: 'noopener' }, 'Buka di Google Maps') : null)),

    h('div', { class: 'status-box' },
      h('p', { class: 'status ' + st.tone }, st.text.split(' · ')[0]),
      h('p', { class: 'small muted' }, st.text.split(' · ')[1] || '')),

    p.verifikasi === 'rs' || p.verifikasi === 'klinik' ? rsBlock(p) : isVerified(p) ? null : unverifiedBlock(p),

    report,

    ratingBlock(p),

    !isVerified(p) || p.verifikasi === 'rs' || p.verifikasi === 'klinik' ? null : h('section', { 'aria-labelledby': 'tim-judul' },
      h('h2', { class: 'eyebrow', id: 'tim-judul' }, 'Terapis'),
      h('ul', { class: 'list' }, p.terapis.map((t) =>
        h('li', {}, h('span', {}, h('strong', {}, t.nama), h('span', { class: 'muted' }, ' · ' + (PROFESI[t.profesi] || t.profesi))),
          h('span', { class: 'small' }, 'STR dicek')))),
      h('p', { class: 'tiny muted mt6' }, 'Diverifikasi taliasa ' + verified + (verifiedDays != null && verifiedDays > 365 ? ' (lebih dari setahun lalu)' : '') + '.')),

    h('section', { 'aria-labelledby': 'mulai-judul' },
      h('h2', { class: 'eyebrow', id: 'mulai-judul' }, 'Cara mulai'),
      h('ol', { class: 'steps' },
        h('li', {}, h('span', { class: 'mono tiny muted' }, '01'), h('strong', {}, 'Hubungi tempat ini'), h('span', { class: 'small muted' }, 'Tanyakan jadwal asesmen awal.')),
        h('li', {}, h('span', { class: 'mono tiny muted' }, '02'), h('strong', {}, 'Asesmen awal'), h('span', { class: 'small muted' }, 'Terapis menilai kebutuhan anak.')),
        h('li', {}, h('span', { class: 'mono tiny muted' }, '03'), h('strong', {}, 'Jadwal terapi'), h('span', { class: 'small muted' }, 'Disusun tempat terapi setelah asesmen.')))),

    h('section', { 'aria-labelledby': 'info-judul' },
      h('h2', { class: 'eyebrow', id: 'info-judul' }, 'Info'),
      h('dl', { class: 'facts' },
        h('dt', {}, 'Terapi'), h('dd', {}, p.terapi.map((k) => label(TERAPI, k)).join(', ') || 'Belum diketahui'),
        h('dt', {}, 'Harga per sesi'), h('dd', {}, h('span', { class: 'mono' }, priceText(p.harga_min, p.harga_max)),
          p.harga_min == null && !(p.harga_laporan || []).length ? [' · ', h('button', { type: 'button', class: 'linkish', onclick: () => report.open() }, 'Tahu harganya? Bagikan')] : null),
        (p.harga_laporan || []).length ? [h('dt', {}, 'Laporan orang tua'), laporanHarga(p)] : null,
        h('dt', {}, 'Pembiayaan'), h('dd', {}, p.pembiayaan.map((k) => label(PEMBIAYAAN, k)).join(', ') || 'Belum diketahui'),
        p.jam ? [h('dt', {}, 'Jam buka'), h('dd', {}, p.jam)] : null)));

  $('#detail').replaceChildren(main, contactPanel(p));
}

function notFound(text) {
  $('#detail').replaceChildren(h('div', { class: 'state detail-main' },
    h('h1', {}, text),
    h('a', { class: 'btn', href: './' }, 'Kembali ke pencarian')));
}

async function init() {
  showDemoBanner(DEMO);
  if (document.referrer && new URL(document.referrer).origin === location.origin && /\/(index\.html)?$/.test(new URL(document.referrer).pathname)) {
    $('#back').href = document.referrer;
  }
  try {
    const places = await fetchPlaces();
    const p = places.find((x) => x.id === id);
    if (p) render(p);
    else notFound('Tempat ini tidak ditemukan atau belum terverifikasi.');
  } catch (err) {
    console.error(err);
    notFound('Data belum bisa dimuat. Coba muat ulang.');
  }
}

init();
