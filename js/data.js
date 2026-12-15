'use strict';
// ───────── 콘텐츠 테이블 (라이브옵스 대상: 이 파일/원격설정만 바꾸면 업데이트) ─────────
const D = {
  version: 1,
  RARITY: [
    { name: '일반', color: '#8b9bb4' },
    { name: '희귀', color: '#0099db' },
    { name: '영웅', color: '#b55088' },
    { name: '전설', color: '#feae34' },
    { name: '신화', color: '#e43b44' },
    { name: '초월', color: '#2ce8f5' },
  ],

  // ── 마왕 능력치 (골드 강화) ──
  STATS: [
    { id: 'atk', name: '공격력', icon: 'c8', desc: '마왕과 군단의 기본 공격력', max: Infinity },
    { id: 'hp', name: '체력', icon: 'c9', desc: '마왕군 전체 체력', max: Infinity },
    { id: 'crit', name: '치명타 확률', icon: 'c10', desc: '치명타 발생 확률', max: 100 },
    { id: 'critDmg', name: '치명타 피해', icon: 'c11', desc: '치명타 시 추가 피해', max: Infinity },
    { id: 'aspd', name: '공격 속도', icon: 'c12', desc: '마왕의 공격 속도', max: 60 },
    { id: 'gold', name: '골드 획득', icon: 'c13', desc: '처치 시 골드 획득량', max: Infinity },
  ],
  statValue(id, L) {
    switch (id) {
      case 'atk': return (10 + 4 * L) * Math.pow(2, Math.floor(L / 25));
      case 'hp': return (150 + 50 * L) * Math.pow(2, Math.floor(L / 25));
      case 'crit': return 0.05 + 0.005 * L;           // 5% → 55%
      case 'critDmg': return 1.5 + 0.05 * L;           // 150% → ∞
      case 'aspd': return 1 + 0.03 * L;                // ×1 → ×2.8
      case 'gold': return 1 + 0.06 * L;
    }
  },
  statCost(id, L) {
    switch (id) {
      case 'atk': return Math.floor(6 * Math.pow(1.085, L) + 4 * L);
      case 'hp': return Math.floor(5 * Math.pow(1.085, L) + 3 * L);
      case 'crit': return Math.floor(80 * Math.pow(1.16, L));
      case 'critDmg': return Math.floor(60 * Math.pow(1.11, L));
      case 'aspd': return Math.floor(150 * Math.pow(1.22, L));
      case 'gold': return Math.floor(40 * Math.pow(1.12, L));
    }
  },
  statFmt(id, v) {
    if (id === 'atk' || id === 'hp') return U.fmt(v);
    if (id === 'aspd' || id === 'gold') return '×' + v.toFixed(2);
    return (v * 100).toFixed(1) + '%';
  },

  // ── 적 스케일 (전역 스테이지 s = (챕터-1)*10 + 단계) ──
  enemyHP: s => 14 * Math.pow(1.18, s - 1) * (1 + 0.07 * (s - 1)),
  enemyAtk: s => 4 * Math.pow(1.155, s - 1) * (1 + 0.04 * (s - 1)),
  goldPerKill: s => 3 * Math.pow(1.165, s - 1) * (1 + 0.05 * (s - 1)),
  bossHPmul: 12,
  bossHP(s) { return this.enemyHP(s) * (s <= 10 ? 5 : s <= 20 ? 9 : this.bossHPmul); },
  bossAtkMul: 1.8,
  bossGoldMul: 20,
  bossTime: 30,
  killsPerStage(s) { return s <= 3 ? 3 : s <= 10 ? 5 : s <= 30 ? 8 : 10; },
  waveSize(s) { return s <= 3 ? 1 : s <= 10 ? 2 : s <= 30 ? 3 : 4; },

  // ── 지역 (챕터 7부터는 '각성' 반복 + 색조 변화) ──
  CHAPTERS: [
    { name: '평화로운 마을 외곽', bg: 'ch1', enemies: ['militia', 'novice'], boss: 'leon', bossName: '견습 용사 레온', taunt: '마왕! 이번엔 내가 끝장내주마!' },
    { name: '성녀의 언덕', bg: 'ch2', enemies: ['novice', 'cleric', 'archer'], boss: 'serena', bossName: '성녀 세레나', taunt: '빛이여… 저 작은 악을 정화하소서!' },
    { name: '무너진 마법탑', bg: 'ch3', enemies: ['mage', 'archer', 'cleric'], boss: 'ordin', bossName: '대마법사 오르딘', taunt: '천 년 전의 봉인술, 다시 보여주지.' },
    { name: '고대 엘프의 숲', bg: 'ch4', enemies: ['elf', 'archer', 'thief'], boss: 'sylva', bossName: '엘프 여왕 실바', taunt: '숲을 더럽힌 대가를 치르게 해주마.' },
    { name: '왕국 성벽', bg: 'ch5', enemies: ['spearman', 'knight', 'thief'], boss: 'garon', bossName: '성기사단장 가론', taunt: '성벽은 단 한 번도 뚫린 적이 없다!' },
    { name: '왕의 옥좌', bg: 'ch6', enemies: ['knight', 'spearman', 'mage', 'elf'], boss: 'arthur', bossName: '전설의 용사 아서', taunt: '다시 봉인해주마, 마왕!' },
  ],
  chapterInfo(ch) {
    const base = this.CHAPTERS[(ch - 1) % this.CHAPTERS.length];
    const loop = Math.floor((ch - 1) / this.CHAPTERS.length);
    return Object.assign({}, base, {
      loop,
      name: loop ? `각성 ${loop} · ${base.name}` : base.name,
      bossName: loop ? `각성한 ${base.bossName}` : base.bossName,
      hue: loop ? (loop * 70) % 360 : 0,
    });
  },

  // ── 몬스터 군단 ──
  // type: melee(근접 돌진) / ranged(투사체) ; aoe: 범위 피해 ; proj: 투사체 아이콘
  MONSTERS: [
    { id: 'goblin', name: '랜턴 고블린', r: 0, sprite: 'goblin', type: 'melee', spd: 1.0 },
    { id: 'slime', name: '어둠 슬라임', r: 0, sprite: 'slime', type: 'melee', spd: 0.8 },
    { id: 'bat', name: '그림자 박쥐', r: 0, sprite: 'bat', type: 'melee', spd: 1.4, fly: true },
    { id: 'shroom', name: '버섯돌이', r: 0, sprite: 'shroom', type: 'ranged', proj: 'a40', spd: 0.9 },
    { id: 'skeleton', name: '해골 병사', r: 1, sprite: 'skeleton', type: 'melee', spd: 1.0 },
    { id: 'frostimp', name: '서리 임프', r: 1, sprite: 'frostimp', type: 'ranged', proj: 'a41', spd: 1.1 },
    { id: 'wisp', name: '도깨비불', r: 1, sprite: 'wisp', type: 'ranged', proj: 'a38', spd: 1.2, fly: true },
    { id: 'fireslime', name: '불꽃 슬라임', r: 1, sprite: 'fireslime', type: 'ranged', proj: 'a39', spd: 0.9 },
    { id: 'iceslime', name: '얼음 슬라임', r: 2, sprite: 'iceslime', type: 'melee', spd: 0.9, aoe: true },
    { id: 'orc', name: '오크 전사', r: 2, sprite: 'orc', type: 'melee', spd: 0.8 },
    { id: 'werewolf', name: '늑대인간', r: 2, sprite: 'werewolf', type: 'melee', spd: 1.6 },
    { id: 'gloomimp', name: '그림자 임프', r: 2, sprite: 'gloomimp', type: 'ranged', proj: 'c16', spd: 1.1 },
    { id: 'eyeball', name: '주시자', r: 2, sprite: 'eyeball', type: 'ranged', proj: 'c29', spd: 1.0, fly: true },
    { id: 'mushking', name: '버섯왕', r: 3, sprite: 'mushking', type: 'ranged', proj: 'a37', spd: 0.8, aoe: true },
    { id: 'treant', name: '썩은 트렌트', r: 3, sprite: 'treant', type: 'melee', spd: 0.7, aoe: true },
    { id: 'dullahan', name: '듀라한', r: 3, sprite: 'dullahan', type: 'melee', spd: 1.1 },
    { id: 'lich', name: '서리 리치', r: 4, sprite: 'lich', type: 'ranged', proj: 'a22', spd: 0.9, aoe: true },
    { id: 'dragon', name: '아기 흑룡', r: 4, sprite: 'dragon', type: 'ranged', proj: 'a1', spd: 1.0, aoe: true, fly: true },
  ],
  monRatio: [0.22, 0.4, 0.7, 1.2, 2.0],       // 마왕 공격력 대비 공격력
  monOwn: [0.01, 0.025, 0.06, 0.15, 0.4],        // 보유 효과(공격력 +%)
  monAtkMul(m, st) { return this.monRatio[m.r] * (1 + 0.12 * (st.lv - 1)) * (1 + 0.35 * (st.star - 1)) * (m.aoe ? 0.75 : 1); },
  monOwnBonus(m, st) { return this.monOwn[m.r] * (1 + 0.15 * (st.lv - 1)) * st.star; },
  monLvCost(m, lv) { return Math.floor((8 + 4 * lv) * Math.pow(1.18, lv - 1) * (1 + m.r * 0.6)); },
  monStarNeed: star => star * 2,      // 다음 별까지 필요한 중복 수
  monMaxStar: 5,
  partyUnlock: [1, 5, 11, 21, 31],    // 슬롯 해금 스테이지

  // ── 소환 ──
  SUMMON: {
    cost1: 50, cost11: 500,
    monRates: [62, 27, 9, 1.8, 0.2],
    gearRates: [52, 30, 12, 4.5, 1.3, 0.2],
    levelXp: lv => 30 + lv * 30,
    levelBonus(lv) { return 1 + (lv - 1) * 0.08; }, // 상위 등급 확률 보정
  },

  // ── 장비 (6등급 × 4성 = 24단계, 4개 합성 → 다음 단계) ──
  GEAR_SLOTS: [
    { id: 'w', name: '무기', stat: '공격력', icons: ['b0', 'b1', 'c46', 'b2', 'b3', 'b4'], names: ['나무 지팡이', '초록 수정 지팡이', '흑철 대검', '청월 지팡이', '별의 날개 지팡이', '태양왕의 홀'] },
    { id: 'a', name: '갑옷', stat: '체력', icons: ['b10', 'b11', 'c47', 'b12', 'b13', 'b14'], names: ['낡은 로브', '잎사귀 망토', '흑철 갑옷', '별빛 로브', '군주의 로브', '황금 왕의 로브'] },
    { id: 'c', name: '장신구', stat: '치명타 피해', icons: ['b15', 'c48', 'b16', 'c49', 'b18', 'b19'], names: ['구리 반지', '홍옥 은반지', '에메랄드 반지', '붉은 눈 부적', '자수정 목걸이', '태양 펜던트'] },
  ],
  gearEquip: i => 0.12 * Math.pow(1.42, i),     // 장착 효과 (+%)
  gearOwn: i => 0.03 * Math.pow(1.42, i),       // 보유 효과 (+%)
  gearName(slot, i) { const g = Math.floor(i / 4); return `${this.GEAR_SLOTS.find(s => s.id === slot).names[g]}`; },

  // ── 마왕 스킬 ──
  SKILLS: [
    { id: 'orb', name: '암흑구', icon: 'c16', unlock: 3, cd: 7, mul: 8, target: 'one', desc: '가장 앞의 적에게 공격력 {m} 피해' },
    { id: 'hellfire', name: '지옥불', icon: 'c17', unlock: 6, cd: 14, mul: 4, target: 'all', desc: '모든 적에게 공격력 {m} 피해' },
    { id: 'rage', name: '마왕의 분노', icon: 'c18', unlock: 12, cd: 30, dur: 10, desc: '10초간 공격 속도 +80%, 공격력 +{m}' , mul: 0.5, target: 'buff' },
    { id: 'meteor', name: '운석 낙하', icon: 'c19', unlock: 21, cd: 40, mul: 15, target: 'all', desc: '모든 적에게 공격력 {m} 피해' },
  ],
  skillMul(sk, lv) { return sk.mul * (1 + 0.25 * (lv - 1)); },
  skillLvCost: lv => Math.floor(20 * Math.pow(1.45, lv - 1)),

  // ── 환생 (재봉인) ──
  PRESTIGE_STAGE: 30,
  soulsFor(maxS) { return maxS < this.PRESTIGE_STAGE ? 0 : Math.floor(0.6 * Math.pow(maxS - 20, 1.35)); },
  PERKS: [
    { id: 'might', name: '마왕의 위엄', icon: 'c15', desc: '모든 공격력 +{v}', per: 0.3, max: Infinity },
    { id: 'greed', name: '황금 탐욕', icon: 'c32', desc: '골드 획득 +{v}', per: 0.35, max: Infinity },
    { id: 'legion', name: '군단의 결속', icon: 'c42', desc: '몬스터 공격력 +{v}', per: 0.4, max: Infinity },
    { id: 'vital', name: '불멸의 육체', icon: 'c9', desc: '체력 +{v}', per: 0.4, max: Infinity },
    { id: 'leap', name: '시작의 도약', icon: 'c55', desc: '환생 후 {v} 스테이지부터 시작', per: 5, max: 20, flat: true },
    { id: 'rest', name: '영원한 휴식', icon: 'c53', desc: '오프라인 보상 +{v}, 최대시간 +1시간', per: 0.15, max: 12 },
  ],
  perkCost: (lv) => Math.floor(3 * Math.pow(1.45, lv)),

  // ── 던전 ──
  DUNGEONS: [
    { id: 'gold', name: '황금 금고', icon: 'c32', key: 'c5', unlock: 11, desc: '30초 동안 금고 경비병을 쓰러뜨려 골드 획득', reward: '골드' },
    { id: 'mana', name: '마력의 샘', icon: 'c1', key: 'c6', unlock: 15, desc: '샘의 수호자를 30초 안에 처치해 마력석 획득', reward: '마력석' },
    { id: 'gem', name: '보석 광산', icon: 'c33', key: 'c7', unlock: 25, desc: '광산의 거인을 30초 안에 처치해 보석 획득', reward: '보석' },
  ],
  dungeonKeys: 2,
  dgBossHP(id, lv, s) { const base = this.enemyHP(Math.max(5, s - 4)); return base * (id === 'mana' ? 16 : 22) * Math.pow(1.25, lv - 1); },
  dgReward(id, lv) { return id === 'mana' ? 40 + lv * 20 : id === 'gem' ? 30 + lv * 8 : 0; },

  // ── 광고 버프 (보상형 광고 1회 = 30분, 최대 2시간 누적) ──
  BUFFS: [
    { id: 'atk', name: '공격력 ×2', icon: 'c8', desc: '모든 공격력 2배' },
    { id: 'gold', name: '골드 ×2', icon: 'c13', desc: '골드 획득량 2배' },
    { id: 'aspd', name: '공속 ×1.5', icon: 'c12', desc: '공격 속도 50% 증가' },
    { id: 'cd', name: '쿨타임 -30%', icon: 'c53', desc: '스킬 재사용 시간 30% 감소' },
  ],
  buffMinutes: 30, buffCap: 120,

  // ── 일일 미션 ──
  DAILY: [
    { id: 'login', name: '마왕성 출근하기', goal: 1, r: { gems: 20 } },
    { id: 'kill', name: '용사 무리 300명 처치', goal: 300, r: { gems: 30 } },
    { id: 'upgrade', name: '능력치 강화 30회', goal: 30, r: { gems: 30 } },
    { id: 'summon', name: '소환 10회', goal: 10, r: { gems: 40 } },
    { id: 'dungeon', name: '던전 2회 도전', goal: 2, r: { mana: 60 } },
    { id: 'buff', name: '버프 2회 사용', goal: 2, r: { gems: 30 } },
    { id: 'boss', name: '보스 용사 1회 처치', goal: 1, r: { tickets: 1 } },
  ],
  dailyBonus: { gems: 150, gearTickets: 3 },
  passXpDaily: 25,

  // ── 업적 (단계형 무한) ──
  ACHIEVE: [
    { id: 'kills', name: '용사 사냥꾼', icon: 'b32', goal: n => Math.floor(100 * Math.pow(3, n)), r: n => ({ gems: 30 + n * 20 }) },
    { id: 'stage', name: '진격의 마왕', icon: 'b41', goal: n => 10 * (n + 1), r: n => ({ gems: 50 + n * 15 }), stat: 'maxStage' },
    { id: 'summons', name: '군단 재건', icon: 'c25', goal: n => Math.floor(10 * Math.pow(2.2, n)), r: n => ({ gems: 40 + n * 20 }) },
    { id: 'upgrades', name: '끝없는 단련', icon: 'b35', goal: n => Math.floor(50 * Math.pow(2.5, n)), r: n => ({ gems: 30 + n * 15 }) },
    { id: 'bosses', name: '용사 퇴치 전문가', icon: 'c22', goal: n => Math.floor(3 * Math.pow(2, n)), r: n => ({ gems: 50 + n * 25 }) },
    { id: 'prestiges', name: '불멸의 마왕', icon: 'c0', goal: n => n + 1, r: n => ({ gems: 200 + n * 100 }) },
  ],

  // ── 출석 (7일 반복) ──
  ATTEND: [
    { gems: 100 }, { mana: 150 }, { tickets: 2 }, { goldHours: 1 }, { gems: 200 }, { gearTickets: 5 }, { gems: 300, tickets: 5 },
  ],

  // ── 마왕 패스 (시즌) ──
  PASS: {
    season: 1, name: '시즌 1 · 봉인이 풀린 밤', days: 42, xpPerLv: 100, levels: 30,
    free: lv => lv % 10 === 0 ? { tickets: 5 } : lv % 5 === 0 ? { gearTickets: 3 } : lv % 2 ? { gems: 30 } : { mana: 80 },
    prem: lv => lv === 30 ? { mythic: 1 } : lv % 10 === 0 ? { gems: 500 } : lv % 5 === 0 ? { tickets: 10 } : lv % 2 ? { gems: 100 } : { mana: 300 },
  },

  // ── 상점 / 인앱결제 상품 (가격: 원) ──
  IAP: [
    { id: 'starter', name: '마왕의 첫 걸음 팩', price: 1200, once: true, tag: '90% 할인', items: { gems: 500, legendTicket: 1, tickets: 10 }, desc: '전설 몬스터 확정 소환권 포함!' },
    { id: 'adfree', name: '광고 제거 + 버프 상시', price: 9900, once: true, tag: 'BEST', items: { adfree: 1, gems: 1000 }, desc: '모든 광고 보상을 즉시 획득, 4종 버프 영구 적용' },
    { id: 'monthly', name: '마왕의 월급 (30일)', price: 5500, tag: '보석 3300', items: { monthly: 30, gems: 300 }, desc: '즉시 보석 300 + 30일간 매일 보석 100' },
    { id: 'pass', name: '마왕 패스 프리미엄', price: 12000, once: true, items: { passPrem: 1 }, desc: '프리미엄 보상 트랙 해금 (신화 소환권 포함)' },
    { id: 'growth1', name: '성장 패키지 I', price: 4900, once: true, reqStage: 20, items: { gems: 1500, mana: 1000, gearTickets: 10 }, desc: '2-10 돌파 기념 성장 지원' },
    { id: 'gems1', name: '보석 한 줌', price: 1200, items: { gems: 120 }, firstBonus: true },
    { id: 'gems2', name: '보석 주머니', price: 5900, items: { gems: 650 }, firstBonus: true },
    { id: 'gems3', name: '보석 상자', price: 12000, items: { gems: 1400 }, firstBonus: true },
    { id: 'gems4', name: '보석 금고', price: 33000, items: { gems: 4000 }, firstBonus: true },
    { id: 'gems5', name: '보석 보물창고', price: 59000, items: { gems: 7500 }, firstBonus: true },
    { id: 'gems6', name: '마왕의 보물산', price: 99000, items: { gems: 13500 }, firstBonus: true },
  ],

  // ── 쿠폰 (원격설정으로 교체 가능) ──
  COUPONS: { 'MAOU2026': { gems: 300 }, 'WELCOME': { tickets: 5 }, 'IDLEKING': { gems: 500, mana: 500 } },

  // ── 메인 퀘스트 (튜토리얼 겸 가이드) ──
  MAINQ: [
    { t: 'upg', k: 'atk', n: 5, text: '공격력 강화 5회', r: { gems: 30 }, go: 'grow' },
    { t: 'stage', n: 3, text: '스테이지 1-3 돌파', r: { gems: 500 }, story: '마왕군 재건 자금을 손에 넣었다!' },
    { t: 'summonM', n: 10, text: '몬스터 10연 소환', r: { gems: 50 }, go: 'summon' },
    { t: 'party', n: 1, text: '몬스터를 군단에 배치', r: { mana: 50 }, go: 'army' },
    { t: 'skill', n: 1, text: '스킬 「암흑구」 사용', r: { gems: 30 } },
    { t: 'upg', k: 'hp', n: 5, text: '체력 강화 5회', r: { gems: 30 }, go: 'grow' },
    { t: 'stage', n: 10, text: '보스 「견습 용사 레온」 처치', r: { gems: 100, gearTickets: 3 } },
    { t: 'summonE', n: 1, text: '장비 소환하기', r: { gears: 1 }, go: 'summon' },
    { t: 'equip', n: 1, text: '장비 장착하기', r: { gems: 30 }, go: 'gear' },
    { t: 'buff', n: 1, text: '버프 사용하기 (첫 1회 무료)', r: { gems: 30, mana: 80 }, open: 'buffs' },
    { t: 'mlevel', n: 1, text: '몬스터 레벨업', r: { mana: 80 }, go: 'army' },
    { t: 'stage', n: 12, text: '스테이지 2-2 돌파', r: { gems: 50 } },
    { t: 'dungeon', n: 1, text: '던전 「황금 금고」 도전', r: { gems: 50 }, go: 'dungeon' },
    { t: 'upg', k: 'crit', n: 3, text: '치명타 확률 강화 3회', r: { gearKit: 4 }, go: 'grow' },
    { t: 'merge', n: 1, text: '장비 합성하기', r: { gearTickets: 5 }, go: 'gear' },
    { t: 'stage', n: 20, text: '보스 「성녀 세레나」 처치', r: { gems: 150, tickets: 3 } },
    { t: 'lvAtk', n: 50, text: '공격력 Lv.50 달성', r: { gems: 80 }, go: 'grow' },
    { t: 'summonM', n: 30, text: '몬스터 30회 소환', r: { tickets: 3 }, go: 'summon' },
    { t: 'stage', n: 30, text: '보스 「대마법사 오르딘」 처치', r: { gems: 200 } },
    { t: 'prestige', n: 1, text: '첫 환생 「재봉인」 하기', r: { gems: 300 }, go: 'grow' },
  ],
  // 고정 퀘스트 이후 무한 생성
  genQuest(i) {
    const k = i % 4, step = Math.floor(i / 4) + 1;
    if (k === 0) return { t: 'stage', n: 30 + step * 10, text: `스테이지 ${Math.floor((30 + step * 10 - 1) / 10) + 1}-10 돌파`, r: { gems: 100 + step * 20 } };
    if (k === 1) return { t: 'lvAtk', n: 50 + step * 25, text: `공격력 Lv.${50 + step * 25} 달성`, r: { gems: 80 + step * 10 }, go: 'grow' };
    if (k === 2) return { t: 'summonM', n: 20 * step, text: `몬스터 ${20 * step}회 소환`, r: { tickets: 3 }, go: 'summon' };
    return { t: 'dungeon', n: 3, text: '던전 3회 도전', r: { mana: 150 + step * 30 }, go: 'dungeon' };
  },
};
if (typeof module !== 'undefined') module.exports = D;
