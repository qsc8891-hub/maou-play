'use strict';
// ───────── 전투 엔진 (Canvas, 논리 해상도 320×200) ─────────
const B = {
  W: 320, H: 200, RS: 2, UM: 1.35,
  t: 0, phase: 'walk', phaseT: 0, scroll: 0,
  allies: [], enemies: [], projs: [], fx: [], floats: [], coins: [],
  stageKills: 0, bossTimer: 0, boss: null, deaths: 0,
  partyHP: 1, partyMax: 1, lordT: 0, cast: 0, rageT: 0, shake: 0, hurtT: 0,
  skillCD: {}, mode: 'stage', dg: null, bgCache: {},
  POS: { lord: [100, 182], slots: [[146, 172], [138, 193], [62, 170], [54, 192], [22, 181]] },

  init() {
    this.cv = document.getElementById('battle');
    this.ctx = this.cv.getContext('2d');
    const fit = () => {
      const cw = this.cv.clientWidth || 360;
      this.RS = Math.max(2, Math.min(4, Math.round(cw * (window.devicePixelRatio || 1) / this.W)));
      this.cv.width = this.W * this.RS; this.cv.height = this.H * this.RS;
      this.ctx.imageSmoothingEnabled = false;
    };
    fit(); window.addEventListener('resize', fit);
    for (const s of D.SKILLS) this.skillCD[s.id] = 0;
    this.rebuildParty();
    this.resetHP();
    this.startWalk();
  },

  // ── 파티 ──
  rebuildParty() {
    const old = {}; for (const a of this.allies) old[a.id] = a;
    this.allies = [];
    S.party.forEach((id, i) => {
      if (!id) return;
      const m = G.mon(id), p = this.POS.slots[i];
      this.allies.push(old[id] && old[id].slot === i ? old[id] : { id, m, slot: i, x: p[0], y: p[1] - (m.fly ? 14 : 0), hx: p[0], t: Math.random() * 2, cd: Math.random(), lunge: 0, tgt: null });
    });
  },
  resetHP() { this.partyMax = G.calc().hp; this.partyHP = this.partyMax; },

  // ── 스테이지 흐름 ──
  curStage() { return G.stageIndex(); },
  isBossStage() { return this.mode === 'stage' && S.sub === 10 && !S.farming; },
  startWalk(dur = 0.9) { this.phase = 'walk'; this.phaseT = dur; },
  spawnWave() {
    const s = this.curStage(), chi = D.chapterInfo(S.ch);
    this.enemies = [];
    if (this.isBossStage()) {
      this.spawnBoss(chi.boss, chi.bossName, D.bossHP(s), D.enemyAtk(s) * D.bossAtkMul, chi.taunt);
      this.bossTimer = D.bossTime;
      Audio2.music('boss'); Audio2.play('boss', 0.8);
    } else {
      const n = D.waveSize(s);
      for (let i = 0; i < n; i++) this.spawnEnemy(U.pick(chi.enemies), D.enemyHP(s), D.enemyAtk(s), i);
    }
    this.phase = 'fight';
  },
  spawnEnemy(key, hp, atk, i) {
    this.enemies.push({ key, hp, max: hp, atk, x: 345 + i * 26 + U.rand(0, 10), y: 170 + U.rand(0, 22), stop: 178 + i * 20 + U.rand(0, 8), t: Math.random(), cd: 0.6 + Math.random() * 0.6, flash: 0, lunge: 0, dead: 0, gold: 1 });
  },
  spawnBoss(key, name, hp, atk, taunt) {
    const b = { key, name, hp, max: hp, atk, x: 370, y: 186, stop: 222, t: 0, cd: 1.2, flash: 0, lunge: 0, dead: 0, boss: true, gold: D.bossGoldMul };
    this.enemies.push(b); this.boss = b;
    UI.banner(`⚔ ${name}`, taunt, 2200, 'red');
  },

  onWaveCleared() {
    if (this.mode === 'dungeon') return this.dgWaveCleared();
    const s = this.curStage();
    if (this.boss) { this.boss = null; return this.chapterClear(); }
    if (this.stageKills >= D.killsPerStage(s)) {
      this.stageKills = 0;
      if (!S.farming) {
        S.sub++;
        this.enterStage();
      }
    }
    this.startWalk();
  },
  enterStage() {
    const s = this.curStage();
    if (s > S.maxStage) { S.maxStage = s; const n = G.partySlots(); if (D.partyUnlock.includes(s)) { UI.toast(`군단 슬롯 ${n}칸 해금!`); G.autoFillParty(false); this.rebuildParty(); } }
    if (s > S.runMax) S.runMax = s;
    const sk = D.SKILLS.find(x => x.unlock === s); if (sk) UI.banner(`새 스킬 해금!`, `「${sk.name}」 — ${sk.desc.replace('{m}', Math.round(sk.mul * 100) + '%')}`, 2400);
    G.changed();
  },
  chapterClear() {
    const chi = D.chapterInfo(S.ch), firstTime = this.curStage() >= S.maxStage;
    S.st.bosses++; G.daily('boss', 1); G.passXp(5);
    Audio2.play('victory', 0.8); Audio2.music('battle');
    const gems = firstTime ? 30 + S.ch * 10 : 0;
    if (gems) G.grant({ gems });
    S.ch++; S.sub = 1; S.farming = false; this.deaths = 0;
    this.enterStage(); this.resetHP();
    const nx = D.chapterInfo(S.ch);
    UI.banner(`${chi.bossName}을(를) 사냥했다!`, (gems ? `💎 ${gems} 획득 · ` : '') + `다음 지역: ${nx.name}`, 2800);
    this.startWalk(1.8);
    UI.onBossKilled && UI.onBossKilled();
  },
  partyDown() {
    this.deaths++;
    const wasBoss = !!this.boss; this.boss = null;
    if (this.mode === 'dungeon') { this.endDungeon(false); return; }
    Audio2.music('battle');
    if (wasBoss) {
      S.sub = 9; S.farming = true;
      UI.banner('보스 공략 실패…', S.runMax >= D.PRESTIGE_STAGE && S.prestiges === 0 ? '막혔다면 「성장 → 환생」으로 재봉인해 더 강해지세요!' : '강해진 뒤 「보스 도전」을 눌러 다시 도전하세요', 3000, 'red');
    } else {
      if (S.sub > 1) S.sub--;
      S.farming = true;
      UI.banner('마왕군 후퇴!', '이전 스테이지에서 힘을 기릅니다', 2200, 'red');
    }
    this.enemies = []; this.stageKills = 0; this.resetHP(); this.startWalk(1.6);
    G.changed();
  },
  challengeBoss() {
    if (this.mode !== 'stage') return;
    S.farming = false; S.sub = Math.min(10, S.sub + (S.sub === 9 ? 1 : 1));
    if (S.sub < 10) { /* 이전 스테이지에서 후퇴한 경우 → 그냥 진격 재개 */ }
    this.enemies = []; this.boss = null; this.stageKills = 0; this.resetHP(); this.startWalk(0.4);
    G.changed();
  },

  // ── 던전 ──
  startDungeon(id) {
    const d = S.dg[id];
    this.mode = 'dungeon';
    this.dg = { id, lv: d.lv, time: 30, kills: 0, gold: 0, win: false };
    this.enemies = []; this.boss = null; this.projs = []; this.resetHP();
    this.phase = 'walk'; this.phaseT = 0.6;
    UI.dungeonHud(true);
    S.st.dungeon++; G.daily('dungeon', 1);
    Audio2.music('boss');
  },
  dgSpawn() {
    const dg = this.dg, s = Math.max(1, S.maxStage);
    if (dg.id === 'gold') {
      const pool = D.chapterInfo(S.ch).enemies;
      for (let i = 0; i < 4; i++) this.spawnEnemy(U.pick(pool), D.enemyHP(s) * 0.7, D.enemyAtk(s) * 0.5, i);
    } else {
      const key = dg.id === 'mana' ? 'ordin' : 'garon';
      this.spawnBoss(key, dg.id === 'mana' ? `샘의 수호자 Lv.${dg.lv}` : `광산의 거인 Lv.${dg.lv}`, D.dgBossHP(dg.id, dg.lv, s), D.enemyAtk(s) * 1.5, '30초 안에 처치하세요!');
    }
    this.phase = 'fight';
  },
  dgWaveCleared() {
    if (this.dg.id === 'gold') { this.startWalk(0.2); return; }
    this.boss = null; this.dg.win = true; this.endDungeon(true);
  },
  endDungeon(win) {
    const dg = this.dg; if (!dg) return;
    this.mode = 'stage'; this.dg = null; this.enemies = []; this.boss = null; this.projs = [];
    UI.dungeonHud(false); Audio2.music('battle');
    let r = null;
    if (dg.id === 'gold') { r = { gold: Math.floor(dg.gold * 4) }; S.dg.gold.keys--; }
    else if (win) { r = dg.id === 'mana' ? { mana: D.dgReward('mana', dg.lv) } : { gems: D.dgReward('gem', dg.lv) }; S.dg[dg.id].keys--; S.dg[dg.id].lv++; }
    if (r) G.grant(r);
    this.resetHP(); this.startWalk(0.8);
    UI.dungeonResult(dg, win || dg.id === 'gold', r);
  },

  // ── 전투 계산 ──
  roll(base) {
    const c = G.calc();
    const crit = Math.random() < c.crit;
    return { dmg: base * (crit ? c.critDmg : 1) * U.rand(0.92, 1.08), crit };
  },
  front() {
    let best = null;
    for (const e of this.enemies) if (!e.dead && e.x < 330 && (!best || e.x < best.x)) best = e;
    return best;
  },
  hit(e, dmg, crit, color) {
    if (!e || e.dead) return;
    e.hp -= dmg; e.flash = 0.12;
    this.floats.push({ x: e.x + U.rand(-6, 6), y: e.y - 50 * (e.boss ? 1.6 : 1), v: U.fmt(dmg), crit, t: 0.8, color });
    Audio2.play(crit ? 'crit' : 'hit', crit ? 0.5 : 0.3, 70);
    for (let i = 0; i < (crit ? 6 : 3); i++) this.fx.push({ k: 'p', x: e.x, y: e.y - 18, vx: U.rand(-60, 60), vy: U.rand(-80, -10), t: 0.4, c: crit ? '#fee761' : '#ffffff' });
    if (e.hp <= 0) this.kill(e);
  },
  kill(e) {
    e.dead = 0.45; e.hp = 0;
    const s = this.curStage();
    const g = D.goldPerKill(this.mode === 'dungeon' ? S.maxStage : s) * G.calc().goldMul * e.gold * (this.mode === 'dungeon' ? 1 : 1);
    if (this.mode === 'dungeon') { this.dg.gold += g; this.dg.kills++; }
    else {
      S.gold += g; this.stageKills++;
      if (Math.random() < 0.04) { S.mana += 1 + Math.floor(s / 20); this.floats.push({ x: e.x, y: e.y - 50, v: '+마력석', t: 1, color: '#b55088' }); }
    }
    S.st.kills++; G.daily('kill', 1);
    if (S.st.kills % 30 === 0) G.passXp(1);
    for (let i = 0; i < 3; i++) this.coins.push({ x: e.x, y: e.y - 16, vx: U.rand(-40, 40), vy: U.rand(-110, -60), t: 0, land: e.y });
    Audio2.play('coin', 0.25, 90);
    if (e.boss) { this.shake = 0.5; for (let i = 0; i < 30; i++) this.fx.push({ k: 'p', x: e.x, y: e.y - 30, vx: U.rand(-140, 140), vy: U.rand(-160, 20), t: 0.9, c: U.pick(['#fee761', '#f77622', '#ffffff']) }); }
    G.changed();
  },

  // ── 스킬 ──
  castSkill(id, manual) {
    const sk = D.SKILLS.find(x => x.id === id);
    if (S.maxStage < sk.unlock || this.skillCD[id] > 0 || this.phase !== 'fight') return false;
    const live = this.enemies.filter(e => !e.dead && e.x < 330);
    if (sk.target !== 'buff' && !live.length) return false;
    const c = G.calc(), mul = D.skillMul(sk, S.skills[id]);
    this.skillCD[id] = sk.cd * (G.buffOn('cd') ? 0.7 : 1);
    S.st.skill++;
    Audio2.play('skill', 0.6, 0);
    this.cast = 0.5;
    if (id === 'orb') { const e = this.front(); this.projs.push({ k: 'orb', x: this.POS.lord[0] + 8, y: this.POS.lord[1] - 26, tgt: e, spd: 300, icon: 'c16', size: 26, dmg: c.atk * mul, aoe: 0, skill: true }); }
    if (id === 'hellfire') { for (const e of live) { this.fx.push({ k: 'pillar', x: e.x, y: e.y, t: 0.7, icon: 'c17' }); const r = this.roll(c.atk * mul); setTimeout(() => this.hit(e, r.dmg, r.crit, '#f77622'), 250); } this.shake = 0.25; }
    if (id === 'rage') { this.rageT = sk.dur; UI.banner('마왕의 분노!', '공격 속도 +80% · 공격력 +' + Math.round(mul * 100) + '%', 1200); }
    if (id === 'meteor') { for (const e of live) this.fx.push({ k: 'meteor', x: e.x + 60, y: -20, tx: e.x, ty: e.y - 10, t: 0, dur: 0.5, e, dmg: c.atk * mul }); }
    G.changed();
    return true;
  },

  // ── 업데이트 ──
  update(dt) {
    this.t += dt;
    const c = G.calc();
    if (Math.abs(this.partyMax - c.hp) > 1) { const r = this.partyHP / this.partyMax; this.partyMax = c.hp; this.partyHP = Math.min(this.partyMax, r * this.partyMax); }
    for (const id in this.skillCD) this.skillCD[id] = Math.max(0, this.skillCD[id] - dt);
    this.rageT = Math.max(0, this.rageT - dt); this.cast = Math.max(0, this.cast - dt);
    this.shake = Math.max(0, this.shake - dt); this.hurtT = Math.max(0, this.hurtT - dt);

    if (this.phase === 'walk') {
      this.scroll += 70 * dt;
      this.partyHP = Math.min(this.partyMax, this.partyHP + this.partyMax * 0.25 * dt);
      this.phaseT -= dt;
      if (this.phaseT <= 0) { if (this.mode === 'dungeon') this.dgSpawn(); else this.spawnWave(); }
    }
    if (this.phase === 'fight') this.updateFight(dt, c);
    if (this.mode === 'dungeon' && this.dg) {
      this.dg.time -= dt; UI.dungeonTime(this.dg.time);
      if (this.dg.time <= 0) { this.endDungeon(this.dg.id === 'gold'); }
    }

    // 투사체
    for (const p of this.projs) {
      if (!p.tgt || p.tgt.dead) { const f = this.front(); if (f) p.tgt = f; else { p.done = true; continue; } }
      const tx = p.tgt.x, ty = p.tgt.y - (p.tgt.boss ? 44 : 22);
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      const step = p.spd * dt;
      if (d <= step + 2) {
        p.done = true;
        const hitList = p.aoe ? this.enemies.filter(e => !e.dead && Math.abs(e.x - p.tgt.x) < p.aoe) : [p.tgt];
        for (const e of hitList) { const r = this.roll(p.dmg); this.hit(e, r.dmg, r.crit, p.skill ? '#b55088' : null); }
        if (p.aoe || p.skill) this.fx.push({ k: 'boom', x: tx, y: ty, t: 0.3, r: p.aoe || 16 });
      } else { p.x += dx / d * step; p.y += dy / d * step; p.rot = (p.rot || 0) + dt * 10; }
    }
    this.projs = this.projs.filter(p => !p.done);

    // 이펙트
    for (const f of this.fx) {
      if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt; f.t -= dt; }
      else if (f.k === 'meteor') {
        f.t += dt; const k = Math.min(1, f.t / f.dur);
        if (k >= 1 && !f.hitDone) { f.hitDone = true; const r = this.roll(f.dmg); this.hit(f.e, r.dmg, r.crit, '#f77622'); this.fx.push({ k: 'boom', x: f.tx, y: f.ty, t: 0.35, r: 28 }); this.shake = 0.3; }
        if (k >= 1) f.dead = true;
      } else f.t -= dt;
    }
    this.fx = this.fx.filter(f => !f.dead && (f.k === 'meteor' || f.t > 0));
    for (const f of this.floats) { f.y -= 22 * dt; f.t -= dt; }
    this.floats = this.floats.filter(f => f.t > 0);
    for (const co of this.coins) {
      co.t += dt;
      if (co.t < 0.45) { co.x += co.vx * dt; co.y += co.vy * dt; co.vy += 380 * dt; if (co.y > co.land) { co.y = co.land; co.vy *= -0.4; } }
      else { const k = Math.min(1, (co.t - 0.45) / 0.35); co.x += (8 - co.x) * k; co.y += (-6 - co.y) * k; if (co.t > 0.8) co.done = true; }
    }
    this.coins = this.coins.filter(c2 => !c2.done);
  },

  updateFight(dt, c) {
    const rage = this.rageT > 0;
    const rageSk = D.SKILLS.find(x => x.id === 'rage');
    const atkNow = c.atk * (rage ? 1 + D.skillMul(rageSk, S.skills.rage) : 1);
    // 마왕 기본 공격
    this.lordT -= dt * c.aspd * (rage ? 1.8 : 1);
    const f = this.front();
    if (f && this.lordT <= 0 && f.x < 320) {
      this.lordT = 1; this.cast = 0.35;
      this.projs.push({ x: this.POS.lord[0] + 14, y: this.POS.lord[1] - 36, tgt: f, spd: 280, icon: 'c16', size: 12, dmg: atkNow, aoe: 0 });
    }
    // 몬스터 공격
    for (const a of this.allies) {
      a.t += dt; a.cd -= dt * a.m.spd * (rage ? 1.3 : 1);
      if (a.lunge > 0) { a.lunge -= dt; const k = 1 - a.lunge / 0.3; a.x = a.hx + Math.sin(k * Math.PI) * (a.reach || 30); if (!a.struck && k > 0.5) { a.struck = true; this.allyHit(a, atkNow, c); } if (a.lunge <= 0) a.x = a.hx; }
      const tgt = this.front();
      if (!tgt || a.cd > 0 || tgt.x > 300) continue;
      a.cd = 1.5; a.tgt = tgt;
      if (a.m.type === 'melee') { a.lunge = 0.3; a.struck = false; a.reach = Math.max(14, Math.min(tgt.x - a.hx - 16, 90)); }
      else this.projs.push({ x: a.x + 10, y: a.y - 26, tgt, spd: 240, icon: a.m.proj, size: a.m.r >= 3 ? 16 : 12, dmg: atkNow * D.monAtkMul(a.m, S.mons[a.id]) * c.monMul, aoe: a.m.aoe ? 45 : 0 });
    }
    // 적 이동/공격
    let alive = 0;
    for (const e of this.enemies) {
      e.t += dt; e.flash = Math.max(0, e.flash - dt);
      if (e.dead) { e.dead -= dt; if (e.dead <= 0) e.gone = true; continue; }
      alive++;
      if (e.x > e.stop) { e.x -= (e.boss ? 45 : 55) * dt; continue; }
      e.cd -= dt;
      if (e.lunge > 0) e.lunge -= dt;
      if (e.cd <= 0) {
        e.cd = e.boss ? 1.6 : 1.3; e.lunge = 0.25;
        this.partyHP -= e.atk * U.rand(0.9, 1.1); this.hurtT = 0.15;
        if (e.boss) this.shake = 0.15;
        if (this.partyHP <= 0) { this.partyHP = 0; this.partyDown(); return; }
      }
    }
    this.enemies = this.enemies.filter(e => !e.gone);
    if (this.boss && this.mode === 'stage') {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) { this.partyDown(); return; }
    }
    if (alive === 0 && this.enemies.length === 0) this.onWaveCleared();
    // 자동 스킬
    if (S.autoSkill) for (const sk of D.SKILLS) if (this.skillCD[sk.id] <= 0 && S.maxStage >= sk.unlock) { if (this.castSkill(sk.id)) break; }
  },
  allyHit(a, atkNow, c) {
    const tgt = a.tgt && !a.tgt.dead ? a.tgt : this.front(); if (!tgt) return;
    const base = atkNow * D.monAtkMul(a.m, S.mons[a.id]) * c.monMul;
    const list = a.m.aoe ? this.enemies.filter(e => !e.dead && Math.abs(e.x - tgt.x) < 45) : [tgt];
    for (const e of list) { const r = this.roll(base); this.hit(e, r.dmg, r.crit); }
    this.fx.push({ k: 'slash', x: tgt.x - 4, y: tgt.y - 18, t: 0.18 });
  },

  // ── 그리기 ──
  bgFor(ch) {
    const chi = D.chapterInfo(ch), key = chi.bg + '_' + chi.hue;
    if (this.bgCache[key]) return this.bgCache[key];
    const src = A.img['bg_' + chi.bg];
    if (!chi.hue) return (this.bgCache[key] = src);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.filter = `hue-rotate(${chi.hue}deg) saturate(1.2)`; x.drawImage(src, 0, 0);
    return (this.bgCache[key] = c);
  },
  draw() {
    const x = this.ctx, W = this.W, H = this.H;
    x.setTransform(this.RS, 0, 0, this.RS, 0, 0);
    x.imageSmoothingEnabled = false;
    const sh = this.shake > 0 ? U.rand(-2, 2) * (this.shake * 4) : 0;
    x.translate(sh, sh * 0.5);
    // 배경 (좌우 반전 타일링으로 이음새 없이 스크롤)
    const bg = this.bgFor(this.mode === 'dungeon' ? 3 : S.ch);
    const s = H / bg.height, bw = bg.width * s;
    const off = this.scroll % (bw * 2);
    for (let i = -1; i < 3; i++) {
      const bx = i * bw - off;
      if (bx > W || bx + bw < 0) continue;
      if (((i % 2) + 2) % 2 === 1) { x.save(); x.translate(bx + bw, 0); x.scale(-1, 1); x.drawImage(bg, 0, 0, bw, H); x.restore(); }
      else x.drawImage(bg, bx, 0, bw, H);
    }
    if (this.mode === 'dungeon') { x.fillStyle = this.dg && this.dg.id === 'gold' ? '#feae3422' : '#68386c22'; x.fillRect(0, 0, W, H); }

    // 유닛 정렬 그리기
    const list = [];
    const walking = this.phase === 'walk';
    const lp = this.POS.lord;
    list.push({ y: lp[1], d: () => {
      const anim = this.cast > 0 ? 'cast' : walking ? 'walk' : 'idle';
      const fr = anim === 'cast' ? A.frameOf('lord', 'cast', 0.5 - this.cast, 12) : A.frameOf('lord', anim, this.t, 10);
      this.shadow(lp[0], lp[1], 12);
      if (this.hurtT > 0) x.globalAlpha = 0.6;
      A.unit(x, 'lord', fr, lp[0], lp[1], this.UM);
      x.globalAlpha = 1;
      if (this.rageT > 0) { x.fillStyle = `rgba(255,40,40,${0.25 + 0.15 * Math.sin(this.t * 20)})`; x.beginPath(); x.ellipse(lp[0], lp[1] - 20, 16, 24, 0, 0, 7); x.fill(); }
    } });
    for (const a of this.allies) list.push({ y: a.y + (a.m.fly ? 14 : 0), d: () => {
      const bob = a.m.fly ? Math.sin(a.t * 4) * 3 : 0;
      this.shadow(a.x, a.y + (a.m.fly ? 14 : 0), 9);
      const blob = a.m.fly || ['slime', 'fireslime', 'iceslime', 'wisp'].includes(a.m.sprite);
      const anim = walking || a.lunge > 0 || blob ? 'walk' : 'idle';
      const breathe = anim === 'idle' ? Math.round(Math.sin(a.t * 3) * 0.6) : 0;
      A.unit(x, a.m.sprite, A.frameOf(a.m.sprite, anim, a.t, 9), a.x, a.y + bob + breathe, this.UM);
    } });
    for (const e of this.enemies) list.push({ y: e.y, d: () => {
      const moving = e.x > e.stop && !e.dead;
      const lx = e.lunge > 0 ? -Math.sin((1 - e.lunge / 0.25) * Math.PI) * 10 : 0;
      this.shadow(e.x, e.y, e.boss ? 20 : 10);
      if (e.dead) x.globalAlpha = Math.max(0, e.dead / 0.45);
      const fr = A.frameOf(e.key, moving ? 'walk' : 'idle', e.t, 9);
      A.unit(x, e.key, fr, e.x + lx, e.y - (e.dead ? (0.45 - e.dead) * 30 : 0), this.UM);
      if (e.flash > 0) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = e.flash * 5; A.unit(x, e.key, fr, e.x + lx, e.y, this.UM); x.globalCompositeOperation = 'source-over'; }
      x.globalAlpha = 1;
      if (!e.dead && !e.boss && e.hp < e.max) { const w = 22; x.fillStyle = '#181425aa'; x.fillRect(e.x - w / 2, e.y - 56, w, 3); x.fillStyle = '#e43b44'; x.fillRect(e.x - w / 2, e.y - 56, w * e.hp / e.max, 3); }
    } });
    list.sort((a, b) => a.y - b.y).forEach(o => o.d());

    // 투사체
    for (const p of this.projs) { x.save(); x.translate(p.x, p.y); if (!p.skill) x.rotate(p.rot || 0); A.icon(x, p.icon, 0, 0, p.size); x.restore(); }
    // 이펙트
    for (const f of this.fx) {
      if (f.k === 'p') { x.fillStyle = f.c; x.globalAlpha = Math.min(1, f.t * 3); x.fillRect(f.x, f.y, 2, 2); x.globalAlpha = 1; }
      else if (f.k === 'slash') { x.strokeStyle = '#ffffff'; x.lineWidth = 2; x.globalAlpha = f.t * 5; x.beginPath(); x.arc(f.x, f.y, 10, -1.2, 0.6); x.stroke(); x.globalAlpha = 1; }
      else if (f.k === 'boom') { x.globalAlpha = f.t * 3; x.fillStyle = '#feae34'; x.beginPath(); x.arc(f.x, f.y, f.r * (1.2 - f.t * 2), 0, 7); x.fill(); x.globalAlpha = 1; }
      else if (f.k === 'pillar') { x.globalAlpha = Math.min(1, f.t * 3); for (let i = 0; i < 3; i++) A.icon(x, f.icon, f.x, f.y - 12 - i * 14, 28); x.globalAlpha = 1; }
      else if (f.k === 'meteor') { const k = Math.min(1, f.t / f.dur); A.icon(x, 'c19', f.x + (f.tx - f.x) * k, f.y + (f.ty - f.y) * k, 30); }
    }
    // 코인
    for (const co of this.coins) A.icon(x, 'a23', co.x, co.y, 9);
    // 데미지 숫자
    x.textAlign = 'center'; x.lineJoin = 'round';
    for (const f of this.floats) {
      x.font = `900 ${f.crit ? 11 : 8}px sans-serif`;
      x.globalAlpha = Math.min(1, f.t * 3);
      x.lineWidth = 2.5; x.strokeStyle = '#181425'; x.strokeText(f.v, f.x, f.y);
      x.fillStyle = f.color || (f.crit ? '#fee761' : '#ffffff'); x.fillText(f.v, f.x, f.y);
    }
    x.globalAlpha = 1;
    // 파티 체력바
    const hw = 40, hx = lp[0] - hw / 2, hy = lp[1] - 68;
    x.fillStyle = '#181425bb'; x.fillRect(hx - 1, hy - 1, hw + 2, 5);
    x.fillStyle = this.partyHP / this.partyMax < 0.3 ? '#e43b44' : '#63c74d'; x.fillRect(hx, hy, hw * this.partyHP / this.partyMax, 3);
    if (this.hurtT > 0) { x.fillStyle = `rgba(255,0,0,${this.hurtT})`; x.fillRect(0, 0, W, H); }
  },
  shadow(px, py, r) { const x = this.ctx; x.fillStyle = '#18142555'; x.beginPath(); x.ellipse(px, py, r, r * 0.3, 0, 0, 7); x.fill(); },
};
