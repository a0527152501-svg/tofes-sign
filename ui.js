// כלים משותפים לממשק

export const $ = (id) => document.getElementById(id);

export const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) e.append(k instanceof Node ? k : document.createTextNode(k));
  return e;
};

// חותך שוליים שקופים סביב הציור
export function trimCanvas(c) {
  const ctx = c.getContext('2d');
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return '';
  const t = document.createElement('canvas');
  t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
  t.getContext('2d').drawImage(c, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
  return t.toDataURL('image/png');
}

// לוח חתימה באצבע או בעכבר. מחזיר { node, get value() }
export function signaturePad(initial, onChange) {
  const canvas = el('canvas', { class: 'sigbox', width: 600, height: 260 });
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
  let value = initial || '';
  if (value) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height); img.src = value; }
  let drawing = false, last = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height }; };
  canvas.onpointerdown = (e) => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(last.x + 0.1, last.y + 0.1); ctx.stroke(); };
  canvas.onpointermove = (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; };
  const end = () => { if (!drawing) return; drawing = false; value = trimCanvas(canvas); onChange?.(value); };
  canvas.onpointerup = end; canvas.onpointercancel = end;
  const clear = el('button', { class: 'ghost', type: 'button', onclick: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); value = ''; onChange?.(''); } }, 'נקה חתימה');
  const node = el('div', {}, canvas, el('div', { class: 'row', style: 'margin-top:6px' }, clear));
  return { node, get value() { return value; } };
}

// טוען תמונה (למשל חותמת), מקטין, ובאופציה הופך רקע לבן לשקוף
export function loadImageFile(file, { maxSize = 600, whiteToAlpha = false } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSize / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (whiteToAlpha) {
        const d = ctx.getImageData(0, 0, c.width, c.height);
        for (let i = 0; i < d.data.length; i += 4) {
          const mn = Math.min(d.data[i], d.data[i + 1], d.data[i + 2]);
          if (mn > 225) d.data[i + 3] = 0;
          else if (mn > 170) d.data[i + 3] = Math.round(((225 - mn) / 55) * d.data[i + 3]);
        }
        ctx.putImageData(d, 0, 0);
      }
      URL.revokeObjectURL(url);
      resolve(trimCanvas(c) || c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('לא הצלחתי לקרוא את התמונה')); };
    img.src = url;
  });
}
