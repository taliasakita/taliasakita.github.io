import { post, DEMO } from './api.js';
import { h, $, $$, showDemoBanner } from './dom.js';
import { TERAPI, PEMBIAYAAN, PROFESI, validateRegistration, withMandiri } from './lib.js';

const KLAIM = (new URLSearchParams(location.search).get('klaim') || '').toUpperCase();
const KLAIM_ID = /^TA-[A-Z0-9-]{1,16}$/.test(KLAIM) ? KLAIM : '';
const MAX_TERAPIS = 20;
let seq = 0;

function checkboxes(container, name, options) {
  container.replaceChildren(...options.map(([k, l]) =>
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name, value: k }), l)));
}

function therapistRow() {
  const id = 't' + ++seq;
  const remove = h('button', { type: 'button', class: 'link-btn small', onclick: () => { row.remove(); syncRows(); } }, 'Hapus terapis ini');
  const row = h('fieldset', { class: 'therapist', dataset: { row: id } },
    h('legend', {}, 'Terapis'),
    h('div', { class: 'grid' },
      h('label', { class: 'field' }, 'Nama sesuai STR', h('input', { class: 'input', name: 'nama', maxlength: '120', required: true })),
      h('label', { class: 'field' }, 'Profesi',
        h('select', { class: 'select', name: 'profesi', required: true },
          Object.entries(PROFESI).map(([k, l]) => h('option', { value: k }, l)))),
      h('label', { class: 'field' }, 'Nomor STR', h('input', { class: 'input mono', name: 'no_str', maxlength: '40', required: true, autocomplete: 'off', 'aria-describedby': id + '-shint' }),
        h('span', { class: 'hint', id: id + '-shint' }, 'Sesuai STR atau data SATUSEHAT SDMK. Tidak perlu unggah dokumen.'))),
    remove);
  return row;
}

function syncRows() {
  const rows = $$('#terapis-list .therapist');
  rows.forEach((r, i) => {
    r.querySelector('legend').textContent = 'Terapis ' + String(i + 1).padStart(2, '0');
    r.querySelector('.link-btn').hidden = rows.length === 1;
  });
  $('#terapis-count').textContent = rows.length === 1 ? 'Wajib minimal 1 terapis dengan STR' : rows.length + ' terapis';
  $('#add').hidden = rows.length >= MAX_TERAPIS;
}

function collect(form) {
  const fd = new FormData(form);
  const v = (k) => String(fd.get(k) || '').trim();
  const money = (k) => {
    const d = v(k).replace(/[^\d]/g, '');
    return d === '' ? NaN : Number(d);
  };
  return {
    website: v('website'),
    klaim_id: KLAIM_ID,
    nama: v('nama'), jenis: v('jenis'), alamat: v('alamat'), kota: v('kota'), maps_url: v('maps_url'),
    wa: v('wa'), email: v('email'), jam: v('jam'), penerimaan: v('penerimaan'),
    terapi: fd.getAll('terapi'), pembiayaan: withMandiri(fd.getAll('pembiayaan')),
    harga_min: money('harga_min'), harga_max: money('harga_max'),
    terapis: $$('#terapis-list .therapist').map((row) => ({
      nama: row.querySelector('[name=nama]').value.trim(),
      profesi: row.querySelector('[name=profesi]').value,
      no_str: row.querySelector('[name=no_str]').value.trim()
    }))
  };
}

/** Tandai field yang salah dan pasang pesan di bawahnya. */
function showErrors(form, errors) {
  $$('.error[data-gen]', form).forEach((e) => e.remove());
  $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  const rows = $$('#terapis-list .therapist');
  let first = null;

  const mark = (el, msg) => {
    if (!el) return;
    const errId = 'err-' + Math.random().toString(36).slice(2, 8);
    const p = h('span', { class: 'error', id: errId, dataset: { gen: '1' } }, msg);
    const target = el.matches('input, select') ? el : null;
    if (target) {
      target.setAttribute('aria-invalid', 'true');
      target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), errId].filter(Boolean).join(' '));
      target.closest('label').append(p);
    } else {
      el.append(p);
    }
    first = first || target || el;
  };

  for (const [k, msg] of Object.entries(errors)) {
    const m = k.match(/^terapis\.(\d+)\.(\w+)$/);
    if (m) {
      const row = rows[Number(m[1])];
      mark(row && row.querySelector('[name=' + m[2] + ']'), msg);
    } else if (k === 'terapi' || k === 'pembiayaan') {
      mark($('#f-' + k), msg);
    } else if (k === 'harga') {
      mark(form.querySelector('[name=harga_min]'), msg);
    } else if (k === 'terapis') {
      mark($('#terapis-list'), msg);
    } else {
      mark(form.querySelector('[name=' + k + ']'), msg);
    }
  }
  if (first) (first.matches('input, select') ? first : first.querySelector('input') || first).focus();
}

const SERVER_FIELD = { harga: 'Periksa harga.', terapis: 'Periksa data terapis.' };

async function onSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const err = $('#form-error');
  err.hidden = true;

  if (!form.querySelector('[name=setuju]').checked) {
    showErrors(form, { setuju: 'Centang pernyataan ini untuk melanjutkan.' });
    return;
  }
  const data = collect(form);
  const errors = validateRegistration(data);
  showErrors(form, errors);
  if (Object.keys(errors).length) return;

  const btn = $('#submit');
  btn.disabled = true;
  btn.textContent = 'Mengirim…';
  try {
    const res = await post('register', data);
    if (!res.ok) {
      if (res.error === 'invalid' && Array.isArray(res.fields)) {
        showErrors(form, Object.fromEntries(res.fields.map((f) => [f, SERVER_FIELD[f] || 'Periksa isian ini.'])));
      }
      throw new Error(res.error === 'rate_limited' ? 'Terlalu banyak pendaftaran dalam satu jam. Coba lagi nanti.' : 'Pendaftaran belum terkirim. Periksa isian yang ditandai.');
    }
    form.hidden = true;
    $('#done-id').textContent = 'ID pengajuan · ' + res.id;
    $('#done').hidden = false;
    $('#done').focus();
  } catch (ex) {
    err.textContent = ex.message.startsWith('HTTP') || ex.name === 'TypeError' ? 'Koneksi gagal. Coba kirim lagi.' : ex.message;
    err.hidden = false;
    err.focus?.();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Kirim pendaftaran';
  }
}

function init() {
  showDemoBanner(DEMO);
  if (KLAIM_ID) {
    const note = $('#klaim');
    note.querySelector('.mono').textContent = KLAIM_ID;
    note.hidden = false;
  }
  checkboxes($('#terapi'), 'terapi', TERAPI);
  checkboxes($('#pembiayaan'), 'pembiayaan', PEMBIAYAAN);
  // Bayar sendiri selalu diterima: tercentang dan tidak bisa dilepas.
  const mandiri = $('#pembiayaan input[value=mandiri]');
  mandiri.checked = true;
  mandiri.disabled = true;
  mandiri.parentElement.append(' (selalu)');
  $('#terapis-list').append(therapistRow());
  syncRows();
  $('#add').addEventListener('click', () => {
    const row = therapistRow();
    $('#terapis-list').append(row);
    syncRows();
    row.querySelector('input').focus();
  });
  $('#form').addEventListener('submit', onSubmit);
}

init();
