'use strict';
// ───────── 화면 / 팝업 ─────────
const UI = {
  tab: 'grow', seg: { grow: 'stat', gear: 'w', summon: 'm' }, mult: 1, panelDirty: true, modalStack: [],

  init() {
    U.applyIcons();
    U.$$('#tabs button').forEach(b => b.onclick = () => { Audio2.play('click', 0.4); this.openTab(b.dataset.tab); });
    U.$$('.side-btn').forEach(b => b.onclick = () => { Audio2.play('click', 0.4); this.open(b.dataset.open); });
    U.$('#btn-settings').onclick = () => this.open('settings');
    U.$('#btn-boss').onclick = () => { B.challengeBoss(); Audio2.play('click'); };
    U.$('#q-btn').onclick = () => this.questAction();
    U.$('#dg-exit').onclick = () => B.endDungeon(false);
    // 스킬 바
    const sb = U.$('#skill-bar');
    sb.innerHTML = D.SKILLS.map(s => `<button class="skill" data-id="${s.id}">${U.ic(s.icon, 28)}<div class="cd"></div><span class="cdt"></span></button>`).join('') + `<button class="auto-btn" id="btn-auto">AUTO</button>`;
    U.$$('.skill', sb).forEach(b => b.onclick = () => {
      const sk = D.SKILLS.find(x => x.id === b.dataset.id);
      if (S.maxStage < sk.unlock) return this.toast(`${G.stageLabel(sk.unlock)} 도달 시 해금`);
      if (!B.castSkill(sk.id, true)) this.toast(B.skillCD[sk.id] > 0 ? '재사용 대기 중' : '적이 없어요');
    });
    U.$('#btn-auto').onclick = () => { S.autoSkill = !S.autoSkill; G.changed(); };
    // 패널 이벤트 위임
    const P = U.$('#panel');
    P.addEventListener('click', e => this.onAct(e));
    // 누르는 동안엔 패널을 다시 그리지 않음 (탭 씹힘 방지)
    document.addEventListener('pointerdown', () => { this.pressing = true; }, true);
    const release = () => setTimeout(() => { this.pressing = false; }, 60);
    document.addEventListener('pointerup', release, true); document.addEventListener('pointercancel', release, true);
    // 길게 누르면 연속 강화
    let hold = null;
    P.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-act="upg"]'); if (!b) return;
      const id = b.dataset.id; let n = 0;
      hold = setTimeout(function rep() { if (G.upgradeStat(id, 1)) { n++; Audio2.play('upgrade', 0.2, 80); G.flush(); UI.renderPanel(true); } hold = setTimeout(rep, Math.max(40, 160 - n * 8)); }, 400);
    });
    const stop = () => { clearTimeout(hold); hold = null; };
    P.addEventListener('pointerup', stop); P.addEventListener('pointercancel', stop); P.addEventListener('pointerleave', stop);
    U.$('#modal-root').addEventListener('click', e => this.onAct(e));
    G.on(() => { this.panelDirty = true; });
    setInterval(() => { if (this.panelDirty) { this.panelDirty = false; this.renderPanel(); } }, 350);
    setInterval(() => this.refreshHUD(), 150);
    this.openTab('grow');
  },

  openTab(t) {
    this.tab = t;
    U.$$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    U.$('#panel').scrollTop = 0;
    this.renderPanel(true);
  },

  // ── 빠른 갱신 (HUD) ──
  refreshHUD() {
    G.flush();
    const set = (sel, v) => { const e = U.$(sel + ' span'); if (e.textContent !== v) { e.textContent = v; } };
    set('#cur-gold', U.fmt(S.gold)); set('#cur-gems', U.fmt(S.gems)); set('#cur-mana', U.fmt(S.mana));
    // 스테이지
    const chi = D.chapterInfo(S.ch);
    const inDg = B.mode === 'dungeon';
    U.$('#stage-name').textContent = inDg ? D.DUNGEONS.find(d => d.id === B.dg.id).name : (S.farming ? '⟳ ' : '') + G.stageLabel(G.stageIndex());
    U.$('#stage-sub').textContent = inDg ? `Lv.${B.dg.lv}` : chi.name;
    const bar = U.$('#stage-bar'), fill = U.$('#stage-bar-fill'), bt = U.$('#stage-bar-text');
    if (B.boss) { bar.classList.add('boss'); fill.style.width = (100 * B.boss.hp / B.boss.max) + '%'; bt.textContent = inDg ? U.fmt(B.boss.hp) : `${B.boss.name} · ${Math.ceil(B.bossTimer)}초`; }
    else if (inDg) { bar.classList.remove('boss'); fill.style.width = '100%'; bt.textContent = `처치 ${B.dg.kills} · ${U.fmt(B.dg.gold * 4)} 골드`; }
    else { bar.classList.remove('boss'); const k = D.killsPerStage(G.stageIndex()); fill.style.width = (100 * B.stageKills / k) + '%'; bt.textContent = S.farming ? '반복 사냥 중' : `${B.stageKills}/${k}`; }
    U.$('#btn-boss').classList.toggle('hidden', !(S.farming && B.mode === 'stage'));
    U.$('#btn-boss').lastChild.textContent = S.sub >= 9 ? '보스 도전' : '다시 진격';
    // 버프
    const br = U.$('#buff-row'); let h = '';
    for (const b of D.BUFFS) if (G.buffOn(b.id)) h += `<div class="buff-chip">${U.ic(b.icon, 16)}${S.iap.adfree ? '∞' : Math.ceil((S.buffs[b.id] - Date.now()) / 60000) + '분'}</div>`;
    if (br.innerHTML !== h) br.innerHTML = h;
    // 스킬
    for (const b of U.$$('.skill')) {
      const sk = D.SKILLS.find(x => x.id === b.dataset.id), cd = B.skillCD[sk.id], locked = S.maxStage < sk.unlock;
      b.classList.toggle('locked', locked); b.classList.toggle('ready', !locked && cd <= 0);
      const tot = sk.cd * (G.buffOn('cd') ? 0.7 : 1);
      b.querySelector('.cd').style.setProperty('--p', (locked ? 100 : 100 * cd / tot) + '%');
      b.querySelector('.cdt').textContent = locked ? '🔒' : cd > 0 ? Math.ceil(cd) : '';
    }
    U.$('#btn-auto').classList.toggle('on', S.autoSkill);
    // 퀘스트
    const q = G.mq(), p = Math.min(G.mqProgress(), q.n), done = p >= q.n;
    U.$('#q-title').textContent = q.text;
    U.$('#q-fill').style.width = (100 * p / q.n) + '%';
    U.$('#q-text').textContent = q.t === 'stage' ? (done ? '완료!' : `${G.stageLabel(Math.max(1, S.maxStage))} / ${G.stageLabel(q.n)}`) : `${U.fmt(p)}/${U.fmt(q.n)}`;
    const rl = G.rewardList(q.r)[0]; const rh = rl ? `${U.ic(rl.ic, 18)}${rl.label}` : '';
    if (U.$('#q-reward').innerHTML !== rh) U.$('#q-reward').innerHTML = rh;
    const qb = U.$('#q-btn'); qb.classList.toggle('claim', done); qb.textContent = done ? '받기' : '바로가기';
    // 알림 점
    const dot = (el, on) => el.classList.toggle('dot', !!on);
    dot(U.$('[data-open="attendance"]'), G.attCan());
    dot(U.$('[data-open="missions"]'), G.dailyClaimable() || G.achClaimable());
    dot(U.$('[data-open="pass"]'), G.passClaimable());
    dot(U.$('[data-open="buffs"]'), S.freeBuffTrial || D.BUFFS.every(b => !G.buffOn(b.id)));
    dot(U.$('[data-tab="army"]'), Object.keys(S.mons).some(id => G.canMonUp(id)) || (S.party.filter(x => x).length < G.partySlots() && Object.keys(S.mons).length > S.party.filter(x => x).length));
    dot(U.$('[data-tab="gear"]'), G.canMerge());
    dot(U.$('[data-tab="dungeon"]'), D.DUNGEONS.some(d => S.maxStage >= d.unlock && S.dg[d.id].keys > 0));
    dot(U.$('[data-tab="summon"]'), S.tickets > 0 || S.gearTickets > 0 || S.legendTicket > 0 || S.mythicTicket > 0);
    dot(U.$('[data-tab="shop"]'), !S.daily.adGem || (S.iap.monthlyUntil > Date.now() && S.iap.monthlyLast !== U.dayKey()));
    this.applyGuide();
  },

  // ── 튜토리얼 가이드 하이라이트 ──
  guideSel() {
    if (S.mq.i >= D.MAINQ.length || G.mqDone()) return null;
    const q = G.mq();
    const tabOf = { upg: 'grow', lvAtk: 'grow', summonM: 'summon', summonE: 'summon', party: 'army', mlevel: 'army', equip: 'gear', merge: 'gear', dungeon: 'dungeon', prestige: 'grow' };
    const t = tabOf[q.t];
    if (U.$('.modal-bg')) {
      if (q.t === 'mlevel') return '[data-act="monLv"]';
      if (q.t === 'buff') return '[data-act="buffAd"]';
      return null;
    }
    if (q.t === 'skill') return '.skill[data-id="orb"]';
    if (q.t === 'buff') return '[data-open="buffs"]';
    if (q.t === 'merge' && !G.canMerge()) return this.tab !== 'summon' ? '#tabs [data-tab="summon"]' : this.seg.summon !== 'e' ? '[data-act="seg"][data-k="summon"][data-id="e"]' : '[data-act="sumE"][data-n="11"]';
    if (t && this.tab !== t) return `#tabs [data-tab="${t}"]`;
    if (q.t === 'summonM' && this.seg.summon !== 'm') return '[data-act="seg"][data-k="summon"][data-id="m"]';
    if (q.t === 'summonE' && this.seg.summon !== 'e') return '[data-act="seg"][data-k="summon"][data-id="e"]';
    if ((q.t === 'upg' || q.t === 'lvAtk') && this.seg.grow !== 'stat') return '[data-act="seg"][data-k="grow"][data-id="stat"]';
    if (q.t === 'prestige' && this.seg.grow !== 'prestige') return '[data-act="seg"][data-k="grow"][data-id="prestige"]';
    switch (q.t) {
      case 'prestige': return '[data-act="prestige"]';
      case 'upg': return `[data-act="upg"][data-id="${q.k}"]`;
      case 'lvAtk': return '[data-act="upg"][data-id="atk"]';
      case 'summonM': return S.gems >= D.SUMMON.cost11 ? '[data-act="sumM"][data-n="11"]' : '[data-act="sumM"][data-n="1"]';
      case 'summonE': return S.gearTickets > 0 ? '[data-act="sumE"][data-mode="ticket"]' : '[data-act="sumE"][data-n="1"]';
      case 'party': return '[data-act="autoParty"]';
      case 'mlevel': return '.mcard[data-act="monDetail"]';
      case 'equip': return '[data-act="equipBest"]';
      case 'merge': return '[data-act="merge"]';
      case 'dungeon': return '[data-act="dgGo"][data-id="gold"]';
    }
    return null;
  },
  applyGuide() {
    const sel = this.guideSel();
    const cur = U.$('.guide');
    const tgt = sel ? U.$(sel) : null;
    if (cur && cur !== tgt) cur.classList.remove('guide');
    if (tgt && !tgt.classList.contains('guide')) tgt.classList.add('guide');
  },
  questAction() {
    const q = G.mq();
    if (G.mqDone()) {
      const done = G.mqClaim(); Audio2.play('upgrade', 0.6);
      this.rewardPopup('퀘스트 완료!', done.r, done.story);
      return;
    }
    if (q.go) this.openTab(q.go);
    if (q.open) this.open(q.open);
    if (q.t === 'stage' || q.t === 'boss') this.toast(S.farming ? '「보스 도전」 버튼으로 진격하세요!' : '마왕군이 자동으로 진격 중이에요');
    if (q.t === 'skill') this.toast('왼쪽 아래 스킬 버튼을 누르세요!');
  },

  // ── 패널 렌더 ──
  renderPanel(force) {
    const P = U.$('#panel'), st = P.scrollTop;
    if (this.pressing && !force) { this.panelDirty = true; return; }
    const html = this['tab_' + this.tab]();
    if (!force && html === this._lastHTML) return;
    this._lastHTML = html;
    P.innerHTML = html;
    // 몬스터 초상 캔버스 채우기
    for (const c of U.$$('[data-portrait]', P)) c.replaceWith(Object.assign(A.portrait(c.dataset.portrait, 64), { className: c.className }));
    P.scrollTop = st;
    this.applyGuide();
  },
  segBar(key, items) { return `<div class="seg">${items.map(([id, n]) => `<button data-act="seg" data-k="${key}" data-id="${id}" class="${this.seg[key] === id ? 'on' : ''}">${n}</button>`).join('')}</div>`; },

  tab_grow() {
    const c = G.calc(), seg = this.seg.grow;
    let h = `<div class="power">${U.ic('c14', 24)}전투력 <b>${U.fmt(c.power)}</b></div>`;
    h += this.segBar('grow', [['stat', '능력치'], ['skill', '스킬'], ['prestige', S.runMax >= D.PRESTIGE_STAGE || S.prestiges ? '환생 ✦' : '환생 🔒']]);
    if (seg === 'stat') {
      h += `<div class="flex-between"><small class="tiny">버튼을 길게 누르면 연속 강화</small><div class="multi">${[1, 10, 100, 0].map(m => `<button data-act="mult" data-m="${m}" class="${this.mult === m ? 'on' : ''}">${m ? '×' + m : 'MAX'}</button>`).join('')}</div></div><div class="mt8"></div>`;
      for (const s of D.STATS) {
        const L = S.lv[s.id], maxed = L >= s.max;
        const n = this.mult || Math.max(1, G.maxAffordable(s.id));
        const cost = G.statCostN(s.id, n), can = !maxed && S.gold >= D.statCost(s.id, L);
        const cur = D.statValue(s.id, L), nxt = D.statValue(s.id, Math.min(s.max, L + n));
        const milestone = (s.id === 'atk' || s.id === 'hp') ? `<span class="badge" style="color:#feae34">Lv.${(Math.floor(L / 25) + 1) * 25} 달성 시 ×2</span>` : '';
        h += `<div class="card row"><div class="stat-ic">${U.ic(s.icon, 34)}</div><div class="grow"><div class="t-name">${s.name} <span class="lv">Lv.${L}${s.max < Infinity ? '/' + s.max : ''}</span></div><div class="t-val">${D.statFmt(s.id, cur)} → ${maxed ? 'MAX' : D.statFmt(s.id, nxt)}</div>${milestone}</div>
          <button class="btn ${can ? 'gold' : 'gray'}" data-act="upg" data-id="${s.id}" ${maxed ? 'disabled' : ''}><span class="btn-col">${maxed ? 'MAX' : `<span>강화 ${n > 1 ? '×' + n : ''}</span><span class="sub">${U.ic('a23', 14)}${U.fmt(cost)}</span>`}</span></button></div>`;
      }
    } else if (seg === 'skill') {
      h += `<div class="tiny center" style="margin-bottom:6px">마력석으로 스킬을 강화하세요. 마력석은 사냥·던전·미션에서 얻어요.</div>`;
      for (const s of D.SKILLS) {
        const lv = S.skills[s.id], locked = S.maxStage < s.unlock, cost = D.skillLvCost(lv);
        h += `<div class="card row ${locked ? 'locked' : ''}" style="${locked ? 'opacity:.5' : ''}"><div class="stat-ic">${U.ic(s.icon, 34)}</div><div class="grow"><div class="t-name">${s.name} <span class="lv">Lv.${lv}</span></div><div class="t-desc">${s.desc.replace('{m}', Math.round(D.skillMul(s, lv) * 100) + '%')} · 쿨 ${s.cd}초</div>${locked ? `<div class="t-desc" style="color:#f6757a">${G.stageLabel(s.unlock)} 도달 시 해금</div>` : ''}</div>
          <button class="btn purple" data-act="skillUp" data-id="${s.id}" ${locked || S.mana < cost ? 'disabled' : ''}><span class="btn-col"><span>강화</span><span class="sub">${U.ic('c1', 14)}${U.fmt(cost)}</span></span></button></div>`;
      }
    } else {
      const souls = D.soulsFor(S.runMax), unlocked = S.runMax >= D.PRESTIGE_STAGE;
      h += `<div class="card center"><div style="font-size:30px">${U.ic('c0', 44)}</div><div class="t-name">보유한 마왕의 혼: <b style="color:#b55088">${U.fmt(S.souls)}</b></div>
        <p class="t-desc">「재봉인」을 하면 스테이지·골드·능력치가 초기화되지만, 도달한 스테이지에 비례해 <b>마왕의 혼</b>을 얻어요.<br>몬스터·장비·보석은 유지됩니다.</p>
        <div class="t-desc">이번 회차 최고: <b>${G.stageLabel(S.runMax)}</b> · 획득 예정: <b style="color:#b55088">${U.fmt(souls)}</b></div>
        <button class="btn ${unlocked ? 'purple' : 'gray'} wide mt8" data-act="prestige" ${unlocked ? '' : 'disabled'}>${unlocked ? '재봉인하고 혼 받기' : `${G.stageLabel(D.PRESTIGE_STAGE)} 도달 시 해금`}</button></div>
        <div class="sec-title">영혼 각인 <small>영구 강화</small></div>`;
      for (const p of D.PERKS) {
        const lv = S.perks[p.id] || 0, cost = D.perkCost(lv), max = lv >= p.max;
        const v = p.flat ? (lv * p.per) : U.pct(lv * p.per);
        h += `<div class="card row"><div class="stat-ic">${U.ic(p.icon, 34)}</div><div class="grow"><div class="t-name">${p.name} <span class="lv">Lv.${lv}${p.max < Infinity ? '/' + p.max : ''}</span></div><div class="t-desc">${p.desc.replace('{v}', v)}</div></div>
          <button class="btn purple" data-act="perk" data-id="${p.id}" ${max || S.souls < cost ? 'disabled' : ''}><span class="btn-col"><span>${max ? 'MAX' : '각인'}</span>${max ? '' : `<span class="sub">${U.ic('c0', 14)}${U.fmt(cost)}</span>`}</span></button></div>`;
      }
    }
    return h;
  },

  monCard(id, opts = {}) {
    const m = G.mon(id), st = S.mons[id], owned = st && st.owned;
    const inParty = S.party.includes(id);
    return `<div class="mcard rc${m.r} ${owned ? '' : 'none'} ${inParty && !opts.noBadge ? 'inparty' : ''} ${G.canMonUp(id) ? 'can-up' : ''}" data-act="${opts.act || 'monDetail'}" data-id="${id}">
      <canvas data-portrait="${m.sprite}"></canvas>
      ${owned ? `<span class="st">${'★'.repeat(st.star)}</span><span class="lvt">Lv.${st.lv}</span>${st.n > 1 ? `<span class="cnt">+${st.n - 1}</span>` : ''}` : ''}
      <div class="nm rtxt${m.r}">${m.name}</div></div>`;
  },
  tab_army() {
    const c = G.calc(), slots = G.partySlots();
    let h = `<div class="sec-title">출전 군단 <small>${S.party.filter(x => x).length}/${slots}</small></div><div class="party">`;
    for (let i = 0; i < 5; i++) {
      const id = S.party[i];
      if (i >= slots) h += `<div class="pslot lock">🔒<br>${G.stageLabel(D.partyUnlock[i])}</div>`;
      else if (id) h += `<div class="pslot">${this.monCard(id, { noBadge: true })}</div>`;
      else h += `<div class="pslot empty">빈 슬롯</div>`;
    }
    h += `</div><div class="row" style="margin-bottom:8px"><button class="btn small purple" data-act="autoParty">자동 배치</button><div class="grow tiny" style="text-align:right">보유 효과: 공격력 <b style="color:var(--green)">+${U.pct(c.ownAtk)}</b></div></div>`;
    const owned = D.MONSTERS.filter(m => S.mons[m.id] && S.mons[m.id].owned).length;
    h += `<div class="sec-title">몬스터 도감 <small>${owned}/${D.MONSTERS.length}</small></div><div class="mgrid">`;
    const list = [...D.MONSTERS].sort((a, b) => (S.mons[b.id] && S.mons[b.id].owned ? 1 : 0) - (S.mons[a.id] && S.mons[a.id].owned ? 1 : 0) || b.r - a.r);
    for (const m of list) h += this.monCard(m.id);
    return h + '</div>';
  },

  tab_gear() {
    const slot = this.seg.gear, def = D.GEAR_SLOTS.find(s => s.id === slot), g = S.gear[slot];
    let h = this.segBar('gear', D.GEAR_SLOTS.map(s => [s.id, s.name]));
    const eq = g.eq;
    h += `<div class="card row"><div class="gitem ${eq >= 0 ? 'rc' + Math.floor(eq / 4) : ''}" style="width:56px;flex:none">${eq >= 0 ? U.ic(def.icons[Math.floor(eq / 4)], 40) + `<span class="stars">${'★'.repeat(eq % 4 + 1)}</span>` : ''}</div>
      <div class="grow"><div class="t-name">${eq >= 0 ? `<span class="rtxt${Math.floor(eq / 4)}">${D.gearName(slot, eq)}</span>` : '장착 없음'}</div>
      <div class="t-val">장착: ${def.stat} +${eq >= 0 ? U.pct(D.gearEquip(eq)) : '0%'}</div><div class="t-desc">보유 효과 합계: ${def.stat} +${U.pct(G.calc().gOwn[slot])}</div></div></div>
      <div class="row" style="margin-bottom:8px"><button class="btn small gold" data-act="equipBest">최고 장비 장착</button><button class="btn small purple" data-act="merge">일괄 합성 (4→1)</button></div><div class="ggrid">`;
    for (let i = 0; i < 24; i++) {
      const r = Math.floor(i / 4), cnt = g.cnt[i];
      h += `<div class="gitem rc${r} ${cnt > 0 || eq === i ? '' : 'none'} ${eq === i ? 'eq' : ''}" data-act="gearDetail" data-slot="${slot}" data-i="${i}">${U.ic(def.icons[r], 36)}<span class="stars">${'★'.repeat(i % 4 + 1)}</span>${cnt > 0 ? `<span class="cnt">${cnt}</span>` : ''}</div>`;
    }
    return h + `</div><p class="tiny center">같은 장비 4개를 합성하면 다음 단계가 돼요. 갖고만 있어도 보유 효과가 적용돼요.</p>`;
  },

  tab_dungeon() {
    let h = `<div class="tiny center" style="margin-bottom:6px">입장권은 매일 자정에 ${D.dungeonKeys}장씩 충전돼요 · 남은 시간 ${U.timeLeft(U.msToMidnight())}</div>`;
    for (const d of D.DUNGEONS) {
      const st = S.dg[d.id], locked = S.maxStage < d.unlock;
      h += `<div class="card" style="${locked ? 'opacity:.5' : ''}"><div class="row"><div class="stat-ic">${U.ic(d.icon, 34)}</div><div class="grow"><div class="t-name">${d.name} ${d.id !== 'gold' ? `<span class="lv">Lv.${st.lv}</span>` : ''}</div><div class="t-desc">${d.desc}</div></div></div>
        <div class="row mt8"><span class="grow tiny">${U.ic(d.key, 18)} 입장권 ${st.keys}/${D.dungeonKeys}</span>
        ${locked ? `<span class="tiny">${G.stageLabel(d.unlock)} 해금</span>` : `
          ${!st.ad ? `<button class="btn small gray" data-act="dgAd" data-id="${d.id}">${U.ic('c63', 14)}+1</button>` : ''}
          ${d.id !== 'gold' && st.lv > 1 ? `<button class="btn small purple" data-act="dgSweep" data-id="${d.id}" ${st.keys > 0 ? '' : 'disabled'}>소탕</button>` : ''}
          <button class="btn small" data-act="dgGo" data-id="${d.id}" ${st.keys > 0 && B.mode === 'stage' ? '' : 'disabled'}>도전</button>`}</div></div>`;
    }
    return h;
  },

  tab_summon() {
    const seg = this.seg.summon;
    let h = this.segBar('summon', [['m', '몬스터 소환'], ['e', '장비 소환']]);
    const isM = seg === 'm';
    const lv = isM ? S.summonLv : S.gearSummonLv, xp = isM ? S.summonXp : S.gearSummonXp;
    const rates = isM ? D.SUMMON.monRates : D.SUMMON.gearRates;
    h += `<div class="summon-hero"><div><b>${isM ? '마계의 문' : '마왕의 무기고'}</b><small>${isM ? '흩어진 부하들을 다시 불러모으자!' : '전설의 장비가 잠들어 있다'}</small></div></div>`;
    h += `<div class="card"><div class="flex-between"><b class="t-name">소환 레벨 ${lv}</b><span class="tiny">${xp}/${D.SUMMON.levelXp(lv)}</span></div><div class="q-prog"><div style="height:100%;width:${100 * xp / D.SUMMON.levelXp(lv)}%;background:#b55088"></div></div>
      <div class="rates">${rates.map((r, i) => `<span class="rtxt${i}">${D.RARITY[i].name} ${(i >= 2 ? r * D.SUMMON.levelBonus(lv) : r).toFixed(2)}%</span>`).join('')}</div></div>`;
    const act = isM ? 'sumM' : 'sumE', tk = isM ? S.tickets : S.gearTickets;
    h += `<div class="sum-btns">
      <button class="btn purple" data-act="${act}" data-n="1"><span class="btn-col"><span>1회 소환</span><span class="sub">${U.ic('a24', 14)}${D.SUMMON.cost1}</span></span></button>
      <button class="btn" data-act="${act}" data-n="11"><span class="btn-col"><span>11회 소환</span><span class="sub">${U.ic('a24', 14)}${D.SUMMON.cost11}</span></span></button></div>`;
    h += `<div class="sum-btns mt8">
      <button class="btn gold" data-act="${act}" data-mode="ticket" ${tk > 0 ? '' : 'disabled'}><span class="btn-col"><span>소환권 사용</span><span class="sub">${U.ic(isM ? 'c2' : 'c3', 14)}보유 ${tk}</span></span></button>
      <button class="btn green" data-act="${act}" data-mode="ad" ${(isM ? S.daily.adSummon : S.daily.adGearSummon) ? 'disabled' : ''}><span class="btn-col"><span>무료 1회</span><span class="sub">${U.ic('c63', 14)}광고 시청</span></span></button></div>`;
    if (isM && (S.legendTicket > 0 || S.mythicTicket > 0)) h += `<div class="sum-btns mt8">${S.legendTicket > 0 ? `<button class="btn gold" data-act="sumM" data-mode="legend">전설 확정 소환 (${S.legendTicket})</button>` : ''}${S.mythicTicket > 0 ? `<button class="btn" data-act="sumM" data-mode="mythic">신화 확정 소환 (${S.mythicTicket})</button>` : ''}</div>`;
    h += `<p class="tiny center">11회 소환은 1회 무료! · 소환할수록 소환 레벨이 올라 상위 등급 확률 증가</p>`;
    return h;
  },

  tab_shop() {
    let h = `<div class="sec-title">무료 보상</div><div class="shop-grid">
      <div class="shop-item">${U.ic('c36', 40)}<b>보석 30</b><small>하루 1회</small><button class="btn small green" data-act="adGem" ${S.daily.adGem ? 'disabled' : ''}>${S.daily.adGem ? '내일 다시' : '광고 보고 받기'}</button></div>
      <div class="shop-item">${U.ic('a44', 40)}<b>마왕의 월급</b><small>${S.iap.monthlyUntil > Date.now() ? `남은 기간 ${U.timeLeft(S.iap.monthlyUntil - Date.now())}` : '미가입'}</small><button class="btn small gold" data-act="monthly" ${S.iap.monthlyUntil > Date.now() && S.iap.monthlyLast !== U.dayKey() ? '' : 'disabled'}>보석 100 받기</button></div></div>`;
    h += `<div class="sec-title mt8">추천 상품</div>`;
    for (const p of D.IAP.filter(p => !p.id.startsWith('gems'))) {
      if (p.once && S.iap.bought[p.id]) continue;
      if (p.reqStage && S.maxStage <= p.reqStage) continue;
      if (p.id === 'pass' && S.pass.premium) continue;
      const items = G.rewardList(p.items).map(r => `<span>${U.ic(r.ic, 20)}${r.name} ${r.label}</span>`).join('');
      h += `<div class="pack">${p.tag ? `<div class="tag">${p.tag}</div>` : ''}<h3>${p.name}</h3><div class="tiny">${p.desc}</div><div class="items">${items}</div><button class="btn gold wide" data-act="buy" data-id="${p.id}">₩${p.price.toLocaleString()}</button></div>`;
    }
    h += `<div class="sec-title">보석</div><div class="shop-grid">`;
    for (const p of D.IAP.filter(p => p.id.startsWith('gems'))) {
      const first = !S.iap.firstBuy[p.id];
      h += `<div class="shop-item">${first ? '<div class="tag">첫 구매 2배</div>' : ''}${U.ic(p.price > 30000 ? 'c33' : 'a24', 40)}<b>${p.name}</b><small>보석 ${U.fmt(p.items.gems * (first ? 2 : 1))}</small><button class="btn small gold" data-act="buy" data-id="${p.id}">₩${p.price.toLocaleString()}</button></div>`;
    }
    h += `</div><p class="tiny center mt8">모든 몬스터·장비는 플레이만으로 얻을 수 있어요.<br><a style="color:var(--muted)" data-act="restore">구매 복원</a></p>`;
    return h;
  },

  // ── 액션 처리 ──
  async onAct(e) {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const a = el.dataset.act, id = el.dataset.id;
    if (a !== 'upg') Audio2.play('click', 0.35);
    switch (a) {
      case 'seg': this.seg[el.dataset.k] = id; this.renderPanel(true); break;
      case 'mult': this.mult = +el.dataset.m; this.renderPanel(true); break;
      case 'upg': {
        const n = this.mult || Math.max(1, G.maxAffordable(id));
        if (G.upgradeStat(id, n)) Audio2.play('upgrade', 0.35, 60); else this.toast('골드가 부족해요');
        break;
      }
      case 'skillUp': if (G.skillUp(id)) Audio2.play('upgrade'); break;
      case 'perk': if (G.perkUp(id)) Audio2.play('upgrade'); break;
      case 'prestige': {
        const souls = D.soulsFor(S.runMax);
        this.confirm(`정말 재봉인할까요?<br><br>스테이지·골드·능력치가 초기화되고<br><b style="color:#b55088">마왕의 혼 ${U.fmt(souls)}</b>을 얻습니다.`, '재봉인', ok => {
          if (!ok) return; G.prestige(); B.enemies = []; B.boss = null; B.resetHP(); B.startWalk(1.5);
          this.banner('재봉인 완료!', `마왕의 혼 ${U.fmt(souls)} 획득 — 더 강하게 돌아왔다!`, 2600); Audio2.play('victory');
        });
        break;
      }
      case 'autoParty': G.autoFillParty(true); B.rebuildParty(); this.toast('가장 강한 몬스터로 배치했어요'); break;
      case 'monDetail': if (S.mons[id] && S.mons[id].owned) this.open('mon', id); else this.toast('소환으로 획득할 수 있어요'); break;
      case 'monLv': if (G.monLevelUp(id)) { Audio2.play('upgrade'); this.refreshModal(); } else this.toast('마력석이 부족해요'); break;
      case 'monStar': if (G.monStarUp(id)) { Audio2.play('summon', 0.6); this.refreshModal(); } break;
      case 'monParty': G.toggleParty(id); B.rebuildParty(); this.refreshModal(); break;
      case 'equipBest': if (G.equipBest()) { Audio2.play('upgrade'); this.toast('최고 장비를 장착했어요'); } else this.toast('이미 최고 장비예요'); break;
      case 'merge': { const n = G.mergeAll(); if (n) { Audio2.play('summon', 0.5); this.toast(`${n}회 합성 완료!`); G.equipBest(); } else this.toast('합성할 장비가 없어요 (같은 장비 4개 필요)'); break; }
      case 'gearDetail': this.open('gear', el.dataset.slot, +el.dataset.i); break;
      case 'gearEquip': G.equip(el.dataset.slot, +el.dataset.i); this.closeModal(); break;
      case 'sumM': case 'sumE': await this.doSummon(a === 'sumM', el.dataset.n ? +el.dataset.n : 0, el.dataset.mode); break;
      case 'dgGo': this.openTab('grow'); B.startDungeon(id); break;
      case 'dgSweep': {
        const st = S.dg[id]; if (st.keys <= 0) break; st.keys--; S.st.dungeon++; G.daily('dungeon', 1);
        const r = id === 'mana' ? { mana: D.dgReward('mana', st.lv - 1) } : { gems: D.dgReward('gem', st.lv - 1) };
        G.grant(r); this.rewardPopup('소탕 완료', r); break;
      }
      case 'dgAd': if (await Monetize.rewarded('dungeon_key')) { S.dg[id].keys++; S.dg[id].ad = true; G.changed(); } break;
      case 'adGem': if (await Monetize.rewarded('shop_gem')) { S.daily.adGem = true; G.grant({ gems: 30 }); this.rewardPopup('무료 보석', { gems: 30 }); } break;
      case 'monthly': { const r = G.monthlyClaim(); if (r) this.rewardPopup('마왕의 월급', r); break; }
      case 'buy': {
        if (await Monetize.purchase(id)) { const items = G.iapGrant(id); Audio2.play('victory', 0.7); this.closeModal(true); this.rewardPopup('구매 완료!', items); }
        break;
      }
      case 'restore': Monetize.restore(); break;
      case 'buffAd': {
        if (S.freeBuffTrial) { S.freeBuffTrial = false; G.addBuff(id); this.toast('첫 버프는 무료!'); }
        else if (await Monetize.rewarded('buff_' + id)) G.addBuff(id);
        Audio2.play('upgrade'); this.refreshModal(); break;
      }
      case 'attClaim': { const r = G.attClaim(); if (r) { Audio2.play('coin'); this.refreshModal(); this.rewardPopup('출석 보상', r); } break; }
      case 'dailyClaim': { const r = G.claimDaily(id); if (r) { Audio2.play('coin'); this.refreshModal(); } break; }
      case 'dailyBonus': { const r = G.claimDailyBonus(); if (r) { this.refreshModal(); this.rewardPopup('일일 미션 올클리어!', r); } break; }
      case 'achClaim': { const r = G.achClaim(id); if (r) { Audio2.play('coin'); this.refreshModal(); } break; }
      case 'passClaim': { const r = G.passClaim(+el.dataset.lv, el.dataset.prem === '1'); if (r) { Audio2.play('coin'); this.refreshModal(); } break; }
      case 'passAll': { let any = 0; for (let i = 1; i <= G.passLv(); i++) { if (G.passClaim(i, false)) any++; if (G.passClaim(i, true)) any++; } if (any) { Audio2.play('coin'); this.refreshModal(); } break; }
      case 'mtab': this.mtab = id; this.refreshModal(); break;
      case 'toggle': S.settings[id] = !S.settings[id]; Audio2.refresh(); this.refreshModal(); break;
      case 'coupon': {
        const r = G.coupon(U.$('#coupon-in').value);
        if (r === 'invalid') this.toast('올바르지 않은 쿠폰이에요'); else if (r === 'used') this.toast('이미 사용한 쿠폰이에요'); else this.rewardPopup('쿠폰 보상', r);
        break;
      }
      case 'reset': this.confirm('모든 진행 상황이 삭제됩니다. 정말 초기화할까요?', '초기화', ok => ok && Save.reset()); break;
      case 'close': this.closeModal(); break;
      case 'offline2': {
        if (await Monetize.rewarded('offline_x2')) { G.grant(this._offline, 1); this.closeModal(); this.rewardPopup('2배 보상 획득!', this._offline, null, 2); }
        break;
      }
      case 'offline1': this.closeModal(); break;
    }
    G.changed();
  },

  async doSummon(isM, n, mode) {
    let count = n;
    if (mode === 'ticket') { const have = isM ? S.tickets : S.gearTickets; count = have >= 10 ? 11 : 1; if (isM) S.tickets -= count === 11 ? 10 : 1; else S.gearTickets -= count === 11 ? 10 : 1; }
    else if (mode === 'ad') { if (!(await Monetize.rewarded(isM ? 'summon_free' : 'gear_free'))) return; if (isM) S.daily.adSummon = true; else S.daily.adGearSummon = true; count = 1; }
    else if (mode === 'legend') { S.legendTicket--; count = 1; }
    else if (mode === 'mythic') { S.mythicTicket--; count = 1; }
    else { const cost = n === 11 ? D.SUMMON.cost11 : D.SUMMON.cost1; if (S.gems < cost) { this.toast('보석이 부족해요'); this.openTab('shop'); return; } S.gems -= cost; }
    Audio2.play('summon', 0.8);
    const res = isM ? G.summonMonsters(count, mode === 'legend' ? 'legend' : mode === 'mythic' ? 'mythic' : 'gems') : G.summonGear(count);
    if (isM) B.rebuildParty();
    this.showSummon(isM, res, n, mode);
  },
  showSummon(isM, res, n, mode) {
    const best = Math.max(...res.map(r => r.r));
    const cards = res.map((r, i) => {
      if (isM) { const m = G.mon(r.id); return `<div class="mcard rc${m.r} ${m.r >= 3 ? 'glow' + m.r : ''}" style="animation-delay:${i * 0.07}s"><canvas data-portrait="${m.sprite}"></canvas>${r.isNew ? '<span class="st" style="color:#63c74d">NEW</span>' : ''}<div class="nm rtxt${m.r}">${m.name}</div></div>`; }
      const def = D.GEAR_SLOTS.find(s => s.id === r.slot);
      return `<div class="gitem rc${r.r} ${r.r >= 4 ? 'glow' + Math.min(4, r.r) : ''}" style="animation-delay:${i * 0.07}s">${U.ic(def.icons[r.r], 36)}<span class="stars">${'★'.repeat(r.idx % 4 + 1)}</span></div>`;
    }).join('');
    const again = mode ? '' : `<button class="btn" data-act="${isM ? 'sumM' : 'sumE'}" data-n="${n}">${n}회 더 (${U.ic('a24', 14)}${n === 11 ? D.SUMMON.cost11 : D.SUMMON.cost1})</button>`;
    this.modal(`<h2>${best >= 3 ? '✨ ' + D.RARITY[best].name + ' 등장! ✨' : '소환 결과'}</h2><div class="result-grid">${cards}</div><div class="modal-btns"><button class="btn gray" data-act="close">확인</button>${again}</div>`, { replace: true });
    if (best >= 3) setTimeout(() => Audio2.play('victory', 0.6), 400);
    if (!isM) G.equipBest();
  },

  // ── 모달 ──
  modal(html, opts = {}) {
    if (opts.replace) this.closeModal(true);
    const bg = U.el(`<div class="modal-bg"><div class="modal">${opts.noX ? '' : '<button class="x" data-act="close">✕</button>'}${html}</div></div>`);
    bg.addEventListener('click', e => { if (e.target === bg && !opts.sticky) this.closeModal(); });
    U.$('#modal-root').appendChild(bg);
    for (const c of U.$$('[data-portrait]', bg)) c.replaceWith(Object.assign(A.portrait(c.dataset.portrait, 64), { className: c.className }));
    this.modalStack.push({ bg, opts });
    return bg;
  },
  closeModal(all) {
    while (this.modalStack.length) {
      const m = this.modalStack.pop(); m.bg.remove(); if (m.opts.onClose) m.opts.onClose();
      if (!all) break;
    }
    this.cur = this.modalStack.length ? this.cur : null;
  },
  refreshModal() { if (!this.cur) return; const [name, ...args] = this.cur; const top = this.modalStack[this.modalStack.length - 1]; if (top) top.bg.remove(), this.modalStack.pop(); this.open(name, ...args); },
  open(name, ...args) {
    const html = this['m_' + name](...args);
    this.cur = [name, ...args];
    this.modal(html);
  },
  confirm(msg, okText, cb) {
    this.modal(`<p>${msg}</p><div class="modal-btns"><button class="btn gray" data-cf="0">취소</button><button class="btn gold" data-cf="1">${okText}</button></div>`, { noX: true, sticky: true });
    const top = this.modalStack[this.modalStack.length - 1].bg;
    top.querySelectorAll('[data-cf]').forEach(b => b.onclick = ev => { ev.stopPropagation(); this.modalStack.pop(); top.remove(); cb(b.dataset.cf === '1'); });
  },
  rewardPopup(title, r, story, mult = 1) {
    const list = G.rewardList(r, mult).map(x => `<div class="reward">${U.ic(x.ic, 32)}<span>${x.label}</span><small class="tiny">${x.name}</small></div>`).join('');
    this.modal(`<h2>${title}</h2>${story ? `<p>${story}</p>` : ''}<div class="reward-list">${list}</div><div class="modal-btns"><button class="btn gold" data-act="close">확인</button></div>`);
    Audio2.play('coin', 0.6);
  },

  m_mon(id) {
    const m = G.mon(id), st = S.mons[id], c = G.calc();
    const lvCost = D.monLvCost(m, st.lv), need = D.monStarNeed(st.star);
    const inParty = S.party.includes(id);
    return `<h2 class="rtxt${m.r}">${m.name}</h2>
      <div class="row"><div class="mcard rc${m.r}" style="width:110px;flex:none"><canvas data-portrait="${m.sprite}"></canvas><span class="st">${'★'.repeat(st.star)}</span><div class="nm">${D.RARITY[m.r].name}</div></div>
      <div class="grow"><div class="t-name">Lv.${st.lv} · ${m.type === 'melee' ? '근접' : '원거리'}${m.aoe ? ' · 범위' : ''}${m.fly ? ' · 비행' : ''}</div>
        <div class="t-desc">공격력: 마왕의 <b style="color:var(--green)">${U.pct(D.monAtkMul(m, st))}</b> (≈${U.fmt(c.atk * D.monAtkMul(m, st) * c.monMul)})</div>
        <div class="t-desc">보유 효과: 전체 공격력 <b style="color:var(--green)">+${U.pct(D.monOwnBonus(m, st))}</b></div>
        <div class="t-desc">승급 재료: ${st.n - 1}/${st.star >= D.monMaxStar ? 'MAX' : need}</div></div></div>
      <div class="modal-btns"><button class="btn ${inParty ? 'gray' : 'green'}" data-act="monParty" data-id="${id}">${inParty ? '군단에서 빼기' : '군단에 배치'}</button></div>
      <div class="modal-btns"><button class="btn purple" data-act="monLv" data-id="${id}" ${S.mana >= lvCost ? '' : 'disabled'}><span class="btn-col"><span>레벨업</span><span class="sub">${U.ic('c1', 14)}${U.fmt(lvCost)} (보유 ${U.fmt(S.mana)})</span></span></button>
        <button class="btn gold" data-act="monStar" data-id="${id}" ${G.canMonUp(id) ? '' : 'disabled'}><span class="btn-col"><span>승급 ★${st.star + 1}</span><span class="sub">중복 ${need}개</span></span></button></div>`;
  },
  m_gear(slot, i) {
    const def = D.GEAR_SLOTS.find(s => s.id === slot), r = Math.floor(i / 4), g = S.gear[slot];
    return `<h2 class="rtxt${r}">${D.gearName(slot, i)} ${'★'.repeat(i % 4 + 1)}</h2>
      <div class="row"><div class="gitem rc${r}" style="width:80px;flex:none">${U.ic(def.icons[r], 56)}</div><div class="grow">
      <div class="t-desc">등급: <b class="rtxt${r}">${D.RARITY[r].name}</b> · 보유 ${g.cnt[i]}개</div>
      <div class="t-val">장착 효과: ${def.stat} +${U.pct(D.gearEquip(i))}</div><div class="t-desc">보유 효과: ${def.stat} +${U.pct(D.gearOwn(i))}</div></div></div>
      <div class="modal-btns"><button class="btn gold" data-act="gearEquip" data-slot="${slot}" data-i="${i}" ${g.cnt[i] > 0 && g.eq !== i ? '' : 'disabled'}>${g.eq === i ? '장착 중' : '장착'}</button></div>`;
  },
  m_attendance() {
    const today = G.attCan() ? S.att.idx % 7 : -1, doneUpTo = S.att.idx % 7;
    let h = `<h2>출석 체크</h2><p class="tiny">7일마다 반복 · 7일차에 큰 보상!</p><div class="att-grid">`;
    D.ATTEND.forEach((r, i) => {
      const rl = G.rewardList(r)[0], done = i < doneUpTo || (!G.attCan() && i === doneUpTo - 1);
      h += `<div class="att ${i === 6 ? 'big' : ''} ${done ? 'done' : ''} ${i === today ? 'today' : ''}">${i + 1}일<br>${U.ic(rl.ic, 30)}<br>${rl.label}${G.rewardList(r).length > 1 ? ' +α' : ''}</div>`;
    });
    return h + `</div><div class="modal-btns"><button class="btn gold" data-act="attClaim" ${G.attCan() ? '' : 'disabled'}>${G.attCan() ? '오늘 보상 받기' : '내일 또 만나요!'}</button></div>`;
  },
  m_missions() {
    const t = this.mtab || 'daily';
    let h = `<h2>미션</h2><div class="seg"><button data-act="mtab" data-id="daily" class="${t === 'daily' ? 'on' : ''}">일일 미션</button><button data-act="mtab" data-id="ach" class="${t === 'ach' ? 'on' : ''}">업적</button></div>`;
    if (t === 'daily') {
      h += `<p class="tiny">초기화까지 ${U.timeLeft(U.msToMidnight())} · 미션 완료 시 패스 경험치 +${D.passXpDaily}</p>`;
      for (const d of D.DAILY) {
        const p = Math.min(S.daily.p[d.id] || 0, d.goal), done = p >= d.goal, got = S.daily.c[d.id], rl = G.rewardList(d.r)[0];
        h += `<div class="card row"><div class="grow"><div class="t-name">${d.name}</div><div class="q-prog"><div style="height:100%;width:${100 * p / d.goal}%;background:#63c74d"></div><span style="position:absolute;inset:0;font-size:9px;text-align:center;line-height:12px">${p}/${d.goal}</span></div></div>
          <button class="btn small ${done && !got ? 'gold' : 'gray'}" data-act="dailyClaim" data-id="${d.id}" ${done && !got ? '' : 'disabled'}>${got ? '완료' : `${U.ic(rl.ic, 14)}${rl.label}`}</button></div>`;
      }
      const all = D.DAILY.every(d => S.daily.c[d.id]);
      h += `<button class="btn ${all && !S.daily.bonus ? 'gold' : 'gray'} wide" data-act="dailyBonus" ${all && !S.daily.bonus ? '' : 'disabled'}>올클리어 보너스: 보석 ${D.dailyBonus.gems} + 장비 소환권 ${D.dailyBonus.gearTickets}${S.daily.bonus ? ' (수령 완료)' : ''}</button>`;
    } else {
      for (const a of D.ACHIEVE) {
        const n = S.ach[a.id] || 0, goal = a.goal(n), v = G.achValue(a), can = v >= goal, rl = G.rewardList(a.r(n))[0];
        h += `<div class="card row"><div class="stat-ic" style="width:36px;height:36px">${U.ic(a.icon, 28)}</div><div class="grow"><div class="t-name">${a.name} <span class="lv">${n + 1}단계</span></div><div class="t-desc">${a.id === 'stage' ? '스테이지 ' + G.stageLabel(goal) + ' 도달' : U.fmt(Math.min(v, goal)) + ' / ' + U.fmt(goal)}</div></div>
          <button class="btn small ${can ? 'gold' : 'gray'}" data-act="achClaim" data-id="${a.id}" ${can ? '' : 'disabled'}>${U.ic(rl.ic, 14)}${rl.label}</button></div>`;
      }
    }
    return h;
  },
  m_pass() {
    const L = G.passLv(), xp = S.pass.xp % D.PASS.xpPerLv;
    let h = `<h2>마왕 패스</h2><p class="tiny center">${D.PASS.name}</p>
      <div class="card"><div class="flex-between"><b>Lv.${L}/${D.PASS.levels}</b><span class="tiny">${L >= D.PASS.levels ? 'MAX' : xp + '/' + D.PASS.xpPerLv}</span></div><div class="q-prog"><div style="height:100%;width:${L >= D.PASS.levels ? 100 : xp}%;background:linear-gradient(90deg,#feae34,#f77622)"></div></div><div class="tiny mt8">경험치: 일일 미션 · 사냥 · 보스 처치</div></div>
      ${S.pass.premium ? '' : `<button class="btn gold wide" data-act="buy" data-id="pass">프리미엄 패스 해금 ₩${D.IAP.find(p => p.id === 'pass').price.toLocaleString()}</button>`}
      <button class="btn green wide mt8" data-act="passAll">받을 수 있는 보상 모두 받기</button>
      <div class="pass-row mt8"><span></span><b class="center tiny">무료</b><b class="center tiny" style="color:var(--gold)">프리미엄</b></div>`;
    for (let i = 1; i <= D.PASS.levels; i++) {
      const fr = G.rewardList(D.PASS.free(i))[0], pr = G.rewardList(D.PASS.prem(i))[0];
      const fGot = S.pass.free.includes(i), pGot = S.pass.prem.includes(i), reach = i <= L;
      h += `<div class="pass-row"><div class="pass-lv ${reach ? 'on' : ''}">${i}</div>
        <div class="pcell ${fGot ? 'got' : reach ? 'can' : ''}" data-act="passClaim" data-lv="${i}" data-prem="0">${U.ic(fr.ic, 22)}${fr.label}</div>
        <div class="pcell prem ${pGot ? 'got' : reach && S.pass.premium ? 'can' : ''} ${S.pass.premium ? '' : 'lock'}" data-act="passClaim" data-lv="${i}" data-prem="1">${S.pass.premium ? '' : '🔒'}${U.ic(pr.ic, 22)}${pr.label}</div></div>`;
    }
    return h;
  },
  m_buffs() {
    let h = `<h2>마왕의 축복</h2><p class="tiny center">광고 1회 시청 = ${D.buffMinutes}분 (최대 ${D.buffCap / 60}시간 누적)${S.iap.adfree ? '<br><b style="color:var(--green)">광고 제거 혜택: 모든 버프 상시 적용 중!</b>' : ''}</p>`;
    for (const b of D.BUFFS) {
      const on = G.buffOn(b.id), left = S.buffs[b.id] - Date.now();
      h += `<div class="card row"><div class="stat-ic">${U.ic(b.icon, 34)}</div><div class="grow"><div class="t-name">${b.name}</div><div class="t-desc">${b.desc}</div>${on ? `<div class="t-val">${S.iap.adfree ? '영구 적용' : '남은 시간 ' + U.timeLeft(left)}</div>` : ''}</div>
        <button class="btn small ${S.freeBuffTrial ? 'gold' : 'green'}" data-act="buffAd" data-id="${b.id}" ${S.iap.adfree || left > (D.buffCap - D.buffMinutes) * 60000 ? 'disabled' : ''}>${S.freeBuffTrial ? '무료 체험' : U.ic('c63', 14) + ' +' + D.buffMinutes + '분'}</button></div>`;
    }
    if (!S.iap.adfree) h += `<button class="btn gold wide" data-act="buy" data-id="adfree">광고 없이 버프 상시 적용 ₩${D.IAP.find(p => p.id === 'adfree').price.toLocaleString()}</button>`;
    return h;
  },
  m_settings() {
    const tg = (id, name) => `<div class="card flex-between"><b>${name}</b><button class="toggle ${S.settings[id] ? 'on' : ''}" data-act="toggle" data-id="${id}"></button></div>`;
    return `<h2>설정</h2>${tg('bgm', '배경음악')}${tg('sfx', '효과음')}
      <div class="card"><b>쿠폰 입력</b><input class="coupon mt8" id="coupon-in" placeholder="쿠폰 코드" autocomplete="off"><button class="btn gold wide mt8" data-act="coupon">사용</button></div>
      <div class="card tiny">버전 ${D.version}.0 · 저장: 이 기기 (자동)<br>아트·사운드: PixelLab AI로 제작</div>
      <div class="modal-btns"><button class="btn gray" data-act="restore">구매 복원</button><button class="btn gray" data-act="reset">데이터 초기화</button></div>`;
  },
  offlinePopup(o) {
    this._offline = { gold: o.gold, mana: o.mana };
    const list = G.rewardList(this._offline).map(x => `<div class="reward">${U.ic(x.ic, 32)}<span>${x.label}</span></div>`).join('');
    this.modal(`<h2>마왕군이 일하고 있었어요!</h2><p>${U.timeLeft(o.t * 1000)} 동안 용사 <b>${U.fmt(o.kills)}</b>명을 사냥했어요.<br><small class="tiny">최대 ${o.capH}시간까지 쌓여요</small></p><div class="reward-list">${list}</div>
      <div class="modal-btns"><button class="btn gray" data-act="offline1">받기</button><button class="btn green" data-act="offline2">${U.ic('c63', 16)} 2배 받기</button></div>`, { sticky: true, noX: true });
    G.grant(this._offline);
  },
  starterOffer() {
    const p = D.IAP.find(x => x.id === 'starter');
    const items = G.rewardList(p.items).map(r => `<div class="reward">${U.ic(r.ic, 32)}<span>${r.label}</span><small class="tiny">${r.name}</small></div>`).join('');
    this.modal(`<h2>🔥 한정 특가 🔥</h2><p><b>${p.name}</b><br>${p.desc}</p><div class="reward-list">${items}</div><p class="tiny">1회 한정 · 상점에서도 구매할 수 있어요</p><div class="modal-btns"><button class="btn gray" data-act="close">다음에</button><button class="btn gold" data-act="buy" data-id="starter">₩${p.price.toLocaleString()}</button></div>`);
  },

  // ── 배너 / 토스트 / 던전 ──
  banner(title, sub, ms = 2000, cls = '') {
    const b = U.$('#banner');
    b.className = cls; b.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`;
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.add('hidden'), ms);
  },
  toast(msg) {
    const t = U.el(`<div class="toast">${msg}</div>`);
    U.$('#toast-root').appendChild(t); setTimeout(() => t.remove(), 2000);
  },
  dungeonHud(on) { U.$('#dungeon-hud').classList.toggle('hidden', !on); },
  dungeonTime(t) { U.$('#dg-time').textContent = Math.max(0, Math.ceil(t)); },
  dungeonResult(dg, win, r) {
    const d = D.DUNGEONS.find(x => x.id === dg.id);
    if (r) this.rewardPopup(`${d.name} ${dg.id === 'gold' ? '종료' : '클리어!'}`, r, dg.id === 'gold' ? `${dg.kills}명 처치` : `Lv.${dg.lv} 돌파 — 다음 단계가 열렸어요`);
    else this.modal(`<h2>${d.name} 실패</h2><p>30초 안에 처치하지 못했어요.<br>입장권은 소모되지 않았어요.</p><div class="modal-btns"><button class="btn gold" data-act="close">확인</button></div>`);
  },
  onBossKilled() {
    if (!S.starterShown && S.maxStage > 20 && !S.iap.bought.starter) { S.starterShown = true; setTimeout(() => this.starterOffer(), 2500); }
  },
};
