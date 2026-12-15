'use strict';
// ───────── 이미지 로더 ─────────
const A = {
  img: {},
  load(onProgress) {
    const list = [];
    for (let i = 1; i <= 6; i++) list.push(['bg_ch' + i, `assets/bg/ch${i}.png`]);
    list.push(['title', 'assets/bg/title.png'], ['icons', 'assets/icons.png'], ['panel', 'assets/ui/panel.png'], ['button', 'assets/ui/button.png']);
    for (const k in MANIFEST) list.push(['u_' + k, MANIFEST[k].src]);
    let done = 0;
    return Promise.all(list.map(([k, src]) => new Promise(res => {
      const im = new Image();
      im.onload = im.onerror = () => { done++; onProgress && onProgress(done / list.length); res(); };
      im.src = src; this.img[k] = im;
    })));
  },
  /** 아이콘 하나를 캔버스에 그리기 */
  icon(ctx, id, x, y, size) {
    const p = U.icPos(id);
    ctx.drawImage(this.img.icons, p.x * 32, p.y * 32, 32, 32, x - size / 2, y - size / 2, size, size);
  },
  /** 유닛 스프라이트: 발 위치 (x,y) 기준 */
  unit(ctx, key, frame, x, y, mul = 1, flip = false) {
    const m = MANIFEST[key]; if (!m) return;
    const s = m.scale * mul, im = this.img['u_' + key];
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, frame * m.fw, 0, m.fw, m.fh, -m.cx * s, -m.foot * s, m.fw * s, m.fh * s);
    ctx.restore();
  },
  frameOf(key, anim, t, fps = 10) {
    const m = MANIFEST[key]; if (!m) return 0;
    const r = m.anim[anim] || m.anim.walk || m.anim.idle;
    return r[0] + (Math.floor(t * fps) % r[1]);
  },
  /** 몬스터 초상 (UI 카드용 작은 캔버스) */
  portrait(key, size = 64) {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const m = MANIFEST[key]; if (!m) return c;
    const im = this.img['u_' + key];
    const draw = () => {
      const fit = Math.min((size * 0.86) / Math.max(m.h, 1), (size * 0.92) / Math.max(m.w || m.h, 1));
      const s = fit >= 1 ? Math.floor(fit) : fit;   // 정수 배율이면 픽셀이 고르게 보인다
      const w = m.fw * s, h = m.fh * s;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(im, 0, 0, m.fw, m.fh, size / 2 - m.cx * s, size * 0.95 - m.foot * s, w, h);
    };
    if (im.complete) draw(); else im.onload = draw;
    return c;
  },
};
