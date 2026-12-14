'use strict';
// ───────── 공용 유틸 ─────────
const U = (() => {
  const units = ['', 'K', 'M', 'B', 'T'];
  for (let a = 0; a < 26; a++) for (let b = 0; b < 26; b++) units.push(String.fromCharCode(97 + a) + String.fromCharCode(97 + b));

  /** 방치형 숫자 표기: 1,234 → 1.23K → 4.5M → … → 1.2aa */
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n);
    if (n < 1000) return Math.floor(n).toString();
    let i = Math.floor(Math.log10(n) / 3);
    if (i >= units.length) i = units.length - 1;
    const v = n / Math.pow(1000, i);
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[i];
  }
  const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  function weighted(weights) { // [{w, v}] → v
    let t = 0; for (const x of weights) t += x.w;
    let r = Math.random() * t;
    for (const x of weights) { if ((r -= x.w) <= 0) return x.v; }
    return weights[weights.length - 1].v;
  }
  /** 로컬 날짜 키 (일일 리셋 기준) */
  function dayKey(t = Date.now()) {
    const d = new Date(t);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function timeLeft(ms) {
    ms = Math.max(0, ms); const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    if (h > 0) return `${h}시간 ${m}분`;
    if (m > 0) return `${m}분 ${ss}초`;
    return `${ss}초`;
  }
  function msToMidnight() { const d = new Date(); d.setHours(24, 0, 0, 0); return d - Date.now(); }
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  /** 아이콘 id ('a23', 'b4', 'c16') → 아틀라스 좌표 */
  function icPos(id) {
    const sheet = id[0], i = parseInt(id.slice(1), 10);
    const base = sheet === 'a' ? 0 : sheet === 'b' ? 4 : 8;
    return { x: i % 16, y: base + Math.floor(i / 16) };
  }
  function ic(id, size) {
    const p = icPos(id);
    return `<i class="ic" style="--x:${p.x};--y:${p.y}${size ? ';--s:' + size + 'px' : ''}"></i>`;
  }
  function applyIcons(root = document) {
    for (const el of root.querySelectorAll('[data-ic]')) {
      const p = icPos(el.dataset.ic); el.style.setProperty('--x', p.x); el.style.setProperty('--y', p.y);
    }
  }
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  return { fmt, pct, clamp, rand, randi, pick, weighted, dayKey, timeLeft, msToMidnight, $, $$, ic, icPos, applyIcons, el };
})();
