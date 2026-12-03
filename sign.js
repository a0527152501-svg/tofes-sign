import * as pdfjsLib from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs';
import { rpc, fromB64 } from './cloud.js';
import { $, el, signaturePad } from './ui.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs';
const token = new URLSearchParams(location.search).get('t') || '';
const ROLE_NAMES = {
  owner: 'בעל ההיתר', supervisor: 'אחראי לביקורת על הביצוע', sub: 'אחראי משנה לביקורת', coord: 'אחראי לתיאום עם מכון הבקרה',
  skeleton: 'אחראי לביצוע שלד הבניין', contractor: 'קבלן רשום', surveyor: 'מודד מוסמך', general: 'חותם',
};

const bigMsg = (icon, title, text) => {
  $('doc').hidden = true; $('bar').hidden = true;
  $('msg').className = '';
  $('msg').replaceChildren(el('div', { class: 'big-msg' }, el('div', { class: 'ic' }, icon), el('h2', {}, title), el('p', { class: 'lead' }, text)));
};

async function main() {
  if (!token) return bigMsg('⚠️', 'קישור לא תקין', 'בקש מהשולח קישור חדש.');
  let data;
  try { data = await rpc('ff_sign_get', { p_token: token }); } catch (e) { return bigMsg('⚠️', 'לא הצלחתי להתחבר', 'בדוק חיבור לאינטרנט ונסה שוב.'); }
  if (data.status === 'signed') return bigMsg('✅', 'הטופס כבר נחתם', 'תודה, אין צורך לעשות דבר נוסף.');
  if (data.status === 'cancelled') return bigMsg('🚫', 'הבקשה בוטלה', 'השולח ביטל את בקשת החתימה.');
  if (data.status === 'expired') return bigMsg('⌛', 'הקישור פג תוקף', 'בקש מהשולח קישור חדש.');
  if (data.status !== 'pending') return bigMsg('⚠️', 'הקישור לא נמצא', 'בקש מהשולח קישור חדש.');

  const roleName = ROLE_NAMES[data.role] || 'חותם';
  $('who').textContent = roleName;
  $('lead').textContent = `${data.name}. עבור על הטופס, ובסוף לחץ "חתום". אי אפשר לשנות את תוכן הטופס.`;
  const pdf = await pdfjsLib.getDocument({ data: fromB64(data.pdf_b64) }).promise;
  const wraps = [];
  const scale = 1.6;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = el('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) });
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    const wrap = el('div', { class: 'pwrap' }, canvas);
    for (const f of data.fields.filter((f) => f.page === i - 1)) {
      const pct = (v, total) => (v / total) * 100 + '%';
      const W = vp.width / scale, H = vp.height / scale;
      const hl = el('div', { class: 'hl' }, el('span', {}, 'כאן תופיע החתימה שלך'));
      const x0 = Math.max(0, f.x0 - 4), w = f.x1 - f.x0 + 8;
      hl.style.cssText = `left:${pct(x0, W)};width:${pct(w, W)};top:${pct(H - (f.y + 32), H)};height:${pct(40, H)}`;
      wrap.append(hl);
    }
    wraps.push(wrap);
  }
  $('pages').replaceChildren(...wraps);
  $('msg').replaceChildren(); $('msg').className = '';
  $('doc').hidden = false; $('bar').hidden = false;
  $('btn-sign').onclick = () => openSignDialog(data, roleName);
}

function openSignDialog(data, roleName) {
  let sig = '';
  const pad = signaturePad('', (v) => (sig = v));
  const name = el('input', { type: 'text', value: data.signer_name || '', autocomplete: 'name' });
  const agree = el('input', { type: 'checkbox' });
  const err = el('div', { class: 'note warn' });
  const send = el('button', { type: 'button' }, 'אישור ושליחה');
  const dlg = el('dialog', { class: 'pdlg' },
    el('h3', {}, 'חתימה'),
    el('p', { class: 'note' }, `חתום בתוך המסגרת באצבע. תחתום בתור: ${roleName}.`),
    pad.node,
    el('div', { class: 'q', style: 'margin-top:10px' }, el('label', { class: 'l' }, 'שם מלא'), name),
    el('label', { class: 'chk', style: 'margin:8px 0' }, agree, el('span', {}, 'ראיתי את הטופס ואני מאשר שהחתימה הזו תופיע עליו')),
    err,
    el('div', { class: 'row' }, send, el('button', { type: 'button', class: 'secondary', onclick: () => dlg.close() }, 'ביטול')));
  send.onclick = async () => {
    if (!sig) { err.textContent = 'חסרה חתימה'; return; }
    if (!name.value.trim()) { err.textContent = 'חסר שם'; return; }
    if (!agree.checked) { err.textContent = 'יש לאשר שראית את הטופס'; return; }
    send.disabled = true; send.textContent = 'שולח…';
    try {
      const r = await rpc('ff_sign_submit', { p_token: token, p_signature: sig, p_signed_name: name.value.trim(), p_ua: navigator.userAgent });
      if (r.error) throw new Error(r.error);
      dlg.close();
      bigMsg('✅', 'החתימה נשלחה', 'תודה! אפשר לסגור את העמוד.');
    } catch (e) {
      err.textContent = 'השליחה נכשלה. נסה שוב.'; send.disabled = false; send.textContent = 'אישור ושליחה';
    }
  };
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

main();
