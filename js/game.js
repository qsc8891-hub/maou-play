'use strict';
// ───────── 게임 규칙 (상태 변경은 전부 여기서) ─────────
const G = {
  _listeners: [],
  on(fn) { this._listeners.push(fn); },
  changed() { this._dirty = true; },
  flush() { if (this._dirty) { this._dirty = false; this._cache = null; for (const f of this._listeners) f(); } },

  stageIndex(ch = S.ch, sub = S.sub) { return (ch - 1) * 10 + sub; },
  stageLabel(s) { return `${Math.floor((s - 1) / 10) + 1}-${((s - 1) % 10) + 1}`; },
  mon(id) { return D.MONSTERS.find(m => m.id === id); },
  buffOn(id) { return S.iap.adfree || S.buffs[id] > Date.now(); },

  // ── 파생 능력치 ──
  calc() {
    if (this._cache) return this._cache;
    const lv = S.lv, P = S.perks;
    let ownAtk = 0;
    for (const id in S.mons) { const st = S.mons[id]; if (st.n > 0 || st.star > 1 || st.owned) ownAtk += D.monOwnBonus(this.mon(id), st); }
    const gOwn = { w: 0, a: 0, c: 0 };
    for (const s of D.GEAR_SLOTS) S.gear[s.id].cnt.forEach((c, i) => { if (c > 0 || S.gear[s.id].eq === i) gOwn[s.id] += D.gearOwn(i); });
    const eq = id => S.gear[id].eq >= 0 ? D.gearEquip(S.gear[id].eq) : 0;
    const might = (P.might || 0) * 0.3;
    const atkMul = (1 + ownAtk + gOwn.w + eq('w')) * (1 + might) * (this.buffOn('atk') ? 2 : 1);
    const atk = D.statValue('atk', lv.atk) * atkMul;
    const hp = D.statValue('hp', lv.hp) * (1 + gOwn.a + eq('a')) * (1 + (P.vital || 0) * 0.4);
    const crit = D.statValue('crit', lv.crit);
    const critDmg = D.statValue('critDmg', lv.critDmg) + gOwn.c + eq('c');
    const aspd = D.statValue('aspd', lv.aspd) * (this.buffOn('aspd') ? 1.5 : 1);
    const goldMul = D.statValue('gold', lv.gold) * (1 + (P.greed || 0) * 0.35) * (this.buffOn('gold') ? 2 : 1);
    const monMul = 1 + (P.legion || 0) * 0.4;
    let partyMul = 0;
    for (const id of S.party) if (id) partyMul += D.monAtkMul(this.mon(id), S.mons[id]) / 1.6;
    const power = atk * aspd * (1 + crit * (critDmg - 1)) * (1 + partyMul * monMul) + hp * 0.2;
    return (this._cache = { atk, hp, crit, critDmg, aspd, goldMul, monMul, ownAtk, gOwn, power });
  },

  // ── 보상 지급 ──
  grant(r, mult = 1) {
    if (!r) return;
    for (const k in r) {
      const v = r[k] * mult;
      switch (k) {
        case 'gold': case 'gems': case 'mana': case 'souls': case 'tickets': case 'gearTickets': case 'legendTicket':
          S[k] = (S[k] || 0) + v; break;
        case 'gears': S.gearTickets += v; break;
        case 'gearKit': S.gear.w.cnt[0] += v; break;
        case 'mythic': S.mythicTicket += v; break;
        case 'goldHours': S.gold += this.goldPerSec() * 3600 * v; break;
        case 'adfree': S.iap.adfree = true; break;
        case 'monthly': S.iap.monthlyUntil = Math.max(Date.now(), S.iap.monthlyUntil) + v * 86400000; break;
        case 'passPrem': S.pass.premium = true; break;
      }
    }
    this.changed();
  },
  rewardList(r, mult = 1) {
    const out = [];
    const map = { gold: ['a23', '골드'], gems: ['a24', '보석'], mana: ['c1', '마력석'], souls: ['c0', '마왕의 혼'], tickets: ['c2', '몬스터 소환권'], gearTickets: ['c3', '장비 소환권'], gears: ['c3', '장비 소환권'], gearKit: ['b0', '합성용 무기'], legendTicket: ['c35', '전설 확정권'], mythic: ['c28', '신화 확정권'], goldHours: ['c32', '골드 꾸러미'], adfree: ['c63', '광고 제거'], monthly: ['a44', '월정액'], passPrem: ['c56', '프리미엄 패스'] };
    for (const k in r) {
      const m = map[k]; if (!m) continue;
      let v = r[k] * mult;
      let label = k === 'goldHours' ? `${v}시간분` : k === 'adfree' || k === 'passPrem' ? '영구' : k === 'monthly' ? `${v}일` : U.fmt(v);
      out.push({ ic: m[0], name: m[1], label });
    }
    return out;
  },

  // ── 능력치 강화 ──
  statCostN(id, n) { let c = 0, L = S.lv[id]; const def = D.STATS.find(s => s.id === id); for (let i = 0; i < n && L + i < def.max; i++) c += D.statCost(id, L + i); return c; },
  maxAffordable(id) { let c = 0, n = 0, L = S.lv[id]; const def = D.STATS.find(s => s.id === id); while (L + n < def.max) { const k = D.statCost(id, L + n); if (c + k > S.gold) break; c += k; n++; if (n > 1000) break; } return n; },
  upgradeStat(id, n) {
    const def = D.STATS.find(s => s.id === id);
    let done = 0;
    while (done < n && S.lv[id] < def.max) {
      const c = D.statCost(id, S.lv[id]);
      if (S.gold < c) break;
      S.gold -= c; S.lv[id]++; done++;
    }
    if (done) {
      S.st.upgrades += done; S.st['upg_' + id] = (S.st['upg_' + id] || 0) + done;
      this.daily('upgrade', done); this.changed();
    }
    return done;
  },

  // ── 소환 ──
  rollRarity(rates, lv) {
    const b = D.SUMMON.levelBonus(lv);
    return U.weighted(rates.map((w, i) => ({ w: i >= 2 ? w * b : w, v: i })));
  },
  summonMonsters(count, mode = 'gems') {
    // mode: gems | ticket | legend | mythic | free
    const res = [];
    for (let i = 0; i < count; i++) {
      let r = mode === 'legend' ? 3 : mode === 'mythic' ? 4 : this.rollRarity(D.SUMMON.monRates, S.summonLv);
      // 첫 11연 소환 영웅 등급 보장 (FTUE)
      if (!S.st.firstMulti && count >= 11 && i === count - 1 && !res.some(x => x.r >= 2)) r = 2;
      const pool = D.MONSTERS.filter(m => m.r === r);
      const m = U.pick(pool);
      const st = S.mons[m.id] || (S.mons[m.id] = { n: 0, lv: 1, star: 1, owned: true });
      const isNew = !st.owned || (st.n === 0 && st.star === 1 && !st.seen);
      st.owned = true; st.seen = true; st.n++;
      res.push({ id: m.id, r: m.r, isNew });
      S.summonXp += 1;
      while (S.summonXp >= D.SUMMON.levelXp(S.summonLv)) { S.summonXp -= D.SUMMON.levelXp(S.summonLv); S.summonLv++; }
    }
    if (count >= 11) S.st.firstMulti = true;
    S.st.summonM += count; S.st.summons += count; this.daily('summon', count);
    // 비어 있는 슬롯 자동 배치
    this.autoFillParty(false);
    this.changed();
    return res;
  },
  summonGear(count) {
    const res = [];
    for (let i = 0; i < count; i++) {
      const slot = U.pick(D.GEAR_SLOTS).id;
      const g = this.rollRarity(D.SUMMON.gearRates, S.gearSummonLv);
      const star = U.weighted([{ w: 70, v: 0 }, { w: 20, v: 1 }, { w: 8, v: 2 }, { w: 2, v: 3 }]);
      const idx = g * 4 + star;
      S.gear[slot].cnt[idx]++;
      res.push({ slot, idx, r: g });
      S.gearSummonXp++;
      while (S.gearSummonXp >= D.SUMMON.levelXp(S.gearSummonLv)) { S.gearSummonXp -= D.SUMMON.levelXp(S.gearSummonLv); S.gearSummonLv++; }
    }
    S.st.summonE += count; S.st.summons += count; this.daily('summon', count);
    this.changed();
    return res;
  },

  // ── 군단 ──
  partySlots() { return D.partyUnlock.filter(u => S.maxStage >= u).length; },
  monPower(id) { const st = S.mons[id]; return st ? D.monAtkMul(this.mon(id), st) : 0; },
  autoFillParty(force) {
    const n = this.partySlots();
    const owned = Object.keys(S.mons).filter(id => S.mons[id].owned).sort((a, b) => this.monPower(b) - this.monPower(a));
    if (force) { S.party = [null, null, null, null, null]; }
    for (let i = 0; i < n; i++) {
      if (S.party[i]) continue;
      const pick = owned.find(id => !S.party.includes(id));
      if (pick) S.party[i] = pick;
    }
    if (S.party.some(x => x)) S.st.party = 1;
    this.changed();
  },
  toggleParty(id) {
    const i = S.party.indexOf(id);
    if (i >= 0) { S.party[i] = null; }
    else {
      const n = this.partySlots();
      const free = S.party.findIndex((x, k) => k < n && !x);
      if (free < 0) { UI.toast('군단 슬롯이 가득 찼어요'); return; }
      S.party[free] = id;
    }
    S.st.party = S.party.some(x => x) ? 1 : 0;
    this.changed();
  },
  monLevelUp(id) {
    const st = S.mons[id], m = this.mon(id), c = D.monLvCost(m, st.lv);
    if (S.mana < c) return false;
    S.mana -= c; st.lv++; S.st.mlevel++; this.changed(); return true;
  },
  monStarUp(id) {
    const st = S.mons[id], need = D.monStarNeed(st.star);
    if (st.star >= D.monMaxStar || st.n - 1 < need) return false;
    st.n -= need; st.star++; this.changed(); return true;
  },
  canMonUp(id) { const st = S.mons[id]; return st && st.owned && ((st.star < D.monMaxStar && st.n - 1 >= D.monStarNeed(st.star))); },

  // ── 장비 ──
  mergeAll() {
    let merged = 0;
    for (const s of D.GEAR_SLOTS) {
      const g = S.gear[s.id];
      for (let i = 0; i < 23; i++) {
        const avail = g.cnt[i] - (g.eq === i ? 1 : 0);
        const k = Math.floor(Math.max(0, avail) / 4);
        if (k > 0) { g.cnt[i] -= k * 4; g.cnt[i + 1] += k; merged += k; }
      }
    }
    if (merged) { S.st.merge += merged; this.changed(); }
    return merged;
  },
  canMerge() { return D.GEAR_SLOTS.some(s => S.gear[s.id].cnt.some((c, i) => i < 23 && c - (S.gear[s.id].eq === i ? 1 : 0) >= 4)); },
  equipBest() {
    let ch = 0;
    for (const s of D.GEAR_SLOTS) {
      const g = S.gear[s.id];
      for (let i = 23; i >= 0; i--) if (g.cnt[i] > 0) { if (g.eq !== i) { g.eq = i; ch++; } break; }
    }
    if (ch) { S.st.equip++; this.changed(); }
    return ch;
  },
  equip(slot, i) { if (S.gear[slot].cnt[i] > 0) { S.gear[slot].eq = i; S.st.equip++; this.changed(); } },

  // ── 스킬 ──
  skillUp(id) {
    const c = D.skillLvCost(S.skills[id]);
    if (S.mana < c) return false;
    S.mana -= c; S.skills[id]++; this.changed(); return true;
  },

  // ── 광고 버프 ──
  addBuff(id) {
    const now = Date.now();
    const cur = Math.max(now, S.buffs[id] || 0);
    S.buffs[id] = Math.min(now + D.buffCap * 60000, cur + D.buffMinutes * 60000);
    S.st.buff++; this.daily('buff', 1); this.changed();
  },

  // ── 환생 ──
  prestige() {
    const souls = D.soulsFor(S.runMax);
    if (souls <= 0) return false;
    S.souls += souls; S.prestiges++; S.st.prestiges++;
    const start = Math.min(D.PERKS.find(p => p.id === 'leap').max, S.perks.leap || 0) * 5;
    S.ch = Math.floor(start / 10) + 1; S.sub = (start % 10) + 1; S.runMax = this.stageIndex(); S.farming = false;
    S.gold = 0; for (const k in S.lv) S.lv[k] = 0;
    this.changed();
    return souls;
  },
  perkUp(id) {
    const p = D.PERKS.find(x => x.id === id), lv = S.perks[id] || 0;
    if (lv >= p.max) return false;
    const c = D.perkCost(lv);
    if (S.souls < c) return false;
    S.souls -= c; S.perks[id] = lv + 1;
    if (id === 'rest') S.offlineCap = 12 + S.perks[id];
    this.changed(); return true;
  },

  // ── 골드 수입 추정 (오프라인/패키지용) ──
  goldPerSec() {
    const s = this.stageIndex();
    return D.goldPerKill(s) * this.calc().goldMul * (D.waveSize(s) / 5);
  },
  offlineReward(sec) {
    const capH = 12 + (S.perks.rest || 0);
    const t = Math.min(sec, capH * 3600);
    const eff = 0.6 * (1 + (S.perks.rest || 0) * 0.15);
    const s = this.stageIndex();
    const kills = Math.floor(t / 5 * D.waveSize(s));
    return { t, gold: Math.floor(this.goldPerSec() * t * eff), mana: Math.floor(t / 90), kills, capH };
  },

  // ── 일일 리셋 / 미션 ──
  checkDay() {
    const k = U.dayKey();
    if (S.day === k) return false;
    S.day = k;
    S.daily = { p: {}, c: {}, bonus: false, adGem: false, adSummon: false };
    for (const d in S.dg) { S.dg[d].keys = Math.max(S.dg[d].keys, D.dungeonKeys); S.dg[d].ad = false; }
    this.daily('login', 1);
    this.changed();
    return true;
  },
  daily(id, n) { S.daily.p[id] = (S.daily.p[id] || 0) + n; },
  dailyDone(d) { return (S.daily.p[d.id] || 0) >= d.goal; },
  claimDaily(id) {
    const d = D.DAILY.find(x => x.id === id);
    if (!this.dailyDone(d) || S.daily.c[id]) return null;
    S.daily.c[id] = true; this.grant(d.r); this.passXp(D.passXpDaily);
    return d.r;
  },
  claimDailyBonus() {
    if (S.daily.bonus || !D.DAILY.every(d => S.daily.c[d.id])) return null;
    S.daily.bonus = true; this.grant(D.dailyBonus); this.passXp(50); return D.dailyBonus;
  },
  dailyClaimable() { return D.DAILY.some(d => this.dailyDone(d) && !S.daily.c[d.id]) || (!S.daily.bonus && D.DAILY.every(d => S.daily.c[d.id])); },

  // ── 업적 ──
  achValue(a) {
    switch (a.id) {
      case 'kills': return S.st.kills; case 'stage': return S.maxStage; case 'summons': return S.st.summons;
      case 'upgrades': return S.st.upgrades; case 'bosses': return S.st.bosses; case 'prestiges': return S.prestiges;
    }
    return 0;
  },
  achClaim(id) {
    const a = D.ACHIEVE.find(x => x.id === id), n = S.ach[id] || 0;
    if (this.achValue(a) < a.goal(n)) return null;
    S.ach[id] = n + 1; const r = a.r(n); this.grant(r); return r;
  },
  achClaimable() { return D.ACHIEVE.some(a => this.achValue(a) >= a.goal(S.ach[a.id] || 0)); },

  // ── 출석 ──
  attCan() { return S.att.last !== U.dayKey(); },
  attClaim() {
    if (!this.attCan()) return null;
    const r = D.ATTEND[S.att.idx % 7];
    S.att.idx++; S.att.last = U.dayKey(); this.grant(r); return r;
  },

  // ── 패스 ──
  passLv() { return Math.min(D.PASS.levels, Math.floor(S.pass.xp / D.PASS.xpPerLv)); },
  passXp(n) { S.pass.xp += n; this.changed(); },
  passClaim(lv, prem) {
    const arr = prem ? S.pass.prem : S.pass.free;
    if (lv > this.passLv() || arr.includes(lv) || (prem && !S.pass.premium)) return null;
    arr.push(lv); const r = prem ? D.PASS.prem(lv) : D.PASS.free(lv); this.grant(r); return r;
  },
  passClaimable() {
    const L = this.passLv();
    for (let i = 1; i <= L; i++) { if (!S.pass.free.includes(i)) return true; if (S.pass.premium && !S.pass.prem.includes(i)) return true; }
    return false;
  },

  // ── 메인 퀘스트 ──
  mq() { return S.mq.i < D.MAINQ.length ? D.MAINQ[S.mq.i] : D.genQuest(S.mq.i - D.MAINQ.length); },
  mqProgress() {
    const q = this.mq(), b = S.mq.base || {};
    const d = k => (S.st[k] || 0) - (b[k] || 0);
    switch (q.t) {
      case 'upg': return d('upg_' + q.k);
      case 'stage': return Math.max(0, S.maxStage - 1);
      case 'summonM': return d('summonM'); case 'summonE': return d('summonE');
      case 'party': return S.party.some(x => x) ? 1 : 0;
      case 'skill': return d('skill'); case 'boss': return d('bosses');
      case 'equip': return D.GEAR_SLOTS.some(s => S.gear[s.id].eq >= 0) ? 1 : 0;
      case 'buff': return d('buff'); case 'mlevel': return d('mlevel'); case 'dungeon': return d('dungeon');
      case 'merge': return d('merge'); case 'lvAtk': return S.lv.atk; case 'prestige': return S.prestiges;
    }
    return 0;
  },
  mqDone() { return this.mqProgress() >= this.mq().n; },
  mqClaim() {
    if (!this.mqDone()) return null;
    const q = this.mq(); this.grant(q.r);
    S.mq.i++; S.mq.base = Object.assign({}, S.st);
    this.changed(); return q;
  },

  // ── 결제 지급 ──
  iapGrant(id) {
    const p = D.IAP.find(x => x.id === id);
    let items = Object.assign({}, p.items);
    if (p.firstBonus && !S.iap.firstBuy[id]) { items.gems *= 2; S.iap.firstBuy[id] = true; }
    S.iap.bought[id] = (S.iap.bought[id] || 0) + 1;
    this.grant(items);
    return items;
  },
  monthlyClaim() {
    if (S.iap.monthlyUntil < Date.now() || S.iap.monthlyLast === U.dayKey()) return null;
    S.iap.monthlyLast = U.dayKey(); const r = { gems: 100 }; this.grant(r); return r;
  },

  coupon(code) {
    code = (code || '').trim().toUpperCase();
    const r = D.COUPONS[code];
    if (!r) return 'invalid';
    if (S.coupons.includes(code)) return 'used';
    S.coupons.push(code); this.grant(r); return r;
  },
};
