// תקשורת עם השרת (סופאבייס): קריאות לפונקציות בלבד, אין גישה ישירה לטבלאות
import { SUPABASE_URL, SUPABASE_KEY, SIGN_BASE_URL } from './config.js';
import { el } from './ui.js';

const OWNER_KEY = 'formfiller.ownerkey.v1';

export async function rpc(name, args = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`שגיאת שרת (${r.status})`);
  return r.json();
}

export const toB64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export const signLink = (token) => {
  const base = SIGN_BASE_URL || location.origin + location.pathname.replace(/[^/]*$/, '').replace(/\/$/, '');
  return `${base}/sign.html?t=${token}`;
};
export const isLocalOnly = () => !SIGN_BASE_URL;

// קוד הבעלים: בפעם הראשונה בוחרים קוד (נרשם בשרת), במכשירים נוספים מזינים אותו שוב
function askKey(message) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', autocomplete: 'off', class: 'ltr', placeholder: 'לפחות 6 תווים' });
    const err = el('div', { class: 'note warn' }, message || '');
    const dlg = el('dialog', { class: 'pdlg' },
      el('h3', {}, 'קוד בעלים'),
      el('p', { class: 'note' }, 'הקוד מגן על שליחת הטפסים לחתימה. בפעם הראשונה בחר קוד וזכור אותו. במכשיר חדש מזינים את אותו קוד.'),
      el('div', { class: 'q' }, input), err,
      el('div', { class: 'row' },
        el('button', { type: 'button', onclick: () => { if (input.value.length < 6) { err.textContent = 'הקוד קצר מדי'; return; } dlg.dataset.v = input.value; dlg.close(); } }, 'אישור'),
        el('button', { type: 'button', class: 'secondary', onclick: () => dlg.close() }, 'ביטול')));
    dlg.addEventListener('close', () => { const v = dlg.dataset.v || null; dlg.remove(); resolve(v); });
    document.body.append(dlg);
    dlg.showModal();
    input.focus();
  });
}

async function ensureKey() {
  let key = localStorage.getItem(OWNER_KEY);
  let msg = '';
  while (!key) {
    key = await askKey(msg);
    if (!key) throw new Error('בוטל');
    const r = await rpc('ff_login', { p_key: key });
    if (r.ok) { localStorage.setItem(OWNER_KEY, key); if (r.first) alert('הקוד נרשם. זכור אותו כדי להתחבר ממכשירים נוספים.'); break; }
    msg = r.error === 'locked' ? 'ננעל זמנית אחרי ניסיונות שגויים. נסה בעוד 15 דקות.' : r.error === 'bad_key' ? 'הקוד שגוי' : 'הקוד קצר מדי';
    key = null;
    if (r.error === 'locked') throw new Error(msg);
  }
  return key;
}

export async function ownerCall(name, args = {}) {
  const key = await ensureKey();
  const r = await rpc(name, { p_key: key, ...args });
  if (r?.error === 'bad_key') { localStorage.removeItem(OWNER_KEY); return ownerCall(name, args); }
  if (r?.error === 'locked') throw new Error('ננעל זמנית אחרי ניסיונות שגויים. נסה בעוד 15 דקות.');
  if (r?.error) throw new Error('שגיאה: ' + r.error);
  return r;
}
