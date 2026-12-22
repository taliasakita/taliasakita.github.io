import { API_URL } from './config.js';
import { withMandiri } from './lib.js';

export const DEMO = !API_URL;
const CACHE_KEY = 'taliasa:list';
const CACHE_MS = 5 * 60 * 1000;

/** Daftar tempat terverifikasi. Disimpan di sessionStorage 5 menit. */
export async function fetchPlaces({ fresh = false } = {}) {
  if (!fresh) {
    try {
      const hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    } catch { /* cache rusak: abaikan */ }
  }
  const url = DEMO ? new URL('data/demo.json', document.baseURI) : API_URL + '?action=list';
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const body = await res.json();
  if (!body.ok) throw new Error(body.error || 'Gagal memuat data');
  body.data = body.data.map((p) => ({ ...p, pembiayaan: withMandiri(p.pembiayaan) }));
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: body.data })); } catch { /* penuh */ }
  return body.data;
}

export function forgetPlaces() {
  try { sessionStorage.removeItem(CACHE_KEY); } catch { /* abaikan */ }
}

/**
 * Kirim ke Apps Script. Content-Type text/plain sengaja dipakai:
 * application/json memicu preflight CORS yang tidak dilayani Apps Script.
 */
export async function post(action, payload) {
  if (DEMO) {
    await new Promise((r) => setTimeout(r, 600));
    return action === 'register' ? { ok: true, id: 'TA-DEMO' + Math.floor(Math.random() * 9000 + 1000) } : { ok: true };
  }
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
    redirect: 'follow'
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

/** ID acak per perangkat untuk membatasi satu skor per tempat. */
export function deviceId() {
  const k = 'taliasa:device';
  let id = localStorage.getItem(k);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(k, id);
  }
  return id;
}
