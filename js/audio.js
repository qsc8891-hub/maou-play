'use strict';
// ───────── 사운드 (PixelLab 생성 BGM/효과음) ─────────
const Audio2 = {
  ctx: null, buf: {}, bgm: null, cur: '', last: {}, ducked: false,
  SFX: ['hit', 'crit', 'coin', 'upgrade', 'summon', 'click', 'victory', 'skill', 'boss'],
  BGM: { battle: { src: 'assets/audio/bgm_battle_loop.mp3', loopStart: 43.189, loopEnd: 87.894 }, boss: { src: 'assets/audio/bgm_boss.mp3' } },
  async init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      await Promise.all(this.SFX.map(async n => {
        try { const r = await fetch(`assets/audio/${n}.wav`); this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { }
      }));
    } catch (e) { console.warn('audio off', e); }
  },
  unlock() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  play(name, vol = 1, minGap = 50) {
    if (!S.settings.sfx || !this.ctx || !this.buf[name]) return;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < minGap) return;
    this.last[name] = now;
    const s = this.ctx.createBufferSource(); s.buffer = this.buf[name];
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(this.master); s.start();
  },
  music(name) {
    if (this.cur === name && this.bgm) return;
    this.cur = name;
    if (this.bgm) { this.bgm.pause(); this.bgm = null; }
    if (!S.settings.bgm) return;
    const def = this.BGM[name];
    const a = new Audio(def.src); a.volume = this.ducked ? 0 : 0.35; a.loop = !def.loopEnd;
    if (def.loopEnd) a.addEventListener('timeupdate', () => { if (a.currentTime >= def.loopEnd) a.currentTime = def.loopStart; });
    a.play().catch(() => { });
    this.bgm = a;
  },
  duck(on) { this.ducked = on; if (this.bgm) this.bgm.volume = on ? 0 : 0.35; },
  refresh() { const n = this.cur; this.cur = ''; if (S.settings.bgm) this.music(n || 'battle'); else if (this.bgm) { this.bgm.pause(); this.bgm = null; } },
};
document.addEventListener('visibilitychange', () => {
  if (!Audio2.bgm) return;
  if (document.hidden) Audio2.bgm.pause(); else if (S.settings.bgm) Audio2.bgm.play().catch(() => { });
});
