'use strict';
// ───────── 저장 / 불러오기 ─────────
// 로컬스토리지 + (네이티브 빌드 시) 클라우드 저장 훅
const SAVE_KEY = 'maou_idle_save_v1';

function newSave() {
  const mons = {};
  const gear = {};
  for (const s of D.GEAR_SLOTS) gear[s.id] = { cnt: new Array(24).fill(0), eq: -1 };
  return {
    v: 1, created: Date.now(), lastSeen: Date.now(),
    gold: 0, gems: 0, mana: 0, souls: 0, tickets: 0, gearTickets: 0, legendTicket: 0, mythicTicket: 0,
    ch: 1, sub: 1, maxStage: 1, runMax: 1, farming: false,
    lv: { atk: 0, hp: 0, crit: 0, critDmg: 0, aspd: 0, gold: 0 },
    mons, party: [null, null, null, null, null],
    gear,
    skills: { orb: 1, hellfire: 1, rage: 1, meteor: 1 }, autoSkill: false,
    perks: {}, prestiges: 0,
    buffs: { atk: 0, gold: 0, aspd: 0, cd: 0 }, freeBuffTrial: true,
    summonLv: 1, summonXp: 0, gearSummonLv: 1, gearSummonXp: 0,
    dg: { gold: { lv: 1, keys: D.dungeonKeys, ad: false }, mana: { lv: 1, keys: D.dungeonKeys, ad: false }, gem: { lv: 1, keys: D.dungeonKeys, ad: false } },
    day: U.dayKey(),
    daily: { p: {}, c: {}, bonus: false, adGem: false, adSummon: false },
    ach: {},
    st: { kills: 0, upgrades: 0, summonM: 0, summonE: 0, bosses: 0, skill: 0, buff: 0, dungeon: 0, mlevel: 0, merge: 0, equip: 0, party: 0, prestiges: 0, summons: 0 },
    att: { idx: 0, last: '' },
    pass: { season: D.PASS.season, xp: 0, free: [], prem: [], premium: false },
    iap: { bought: {}, adfree: false, monthlyUntil: 0, monthlyLast: '', firstBuy: {} },
    mq: { i: 0, base: {} },
    settings: { bgm: true, sfx: true },
    tutorial: false, starterShown: false, coupons: [],
    offlineCap: 12,
  };
}

const Save = {
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return newSave();
      const d = JSON.parse(raw);
      // 신규 필드 병합 (업데이트 호환)
      const base = newSave();
      const merge = (a, b) => { for (const k in b) { if (a[k] === undefined) a[k] = b[k]; else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); } return a; };
      return merge(d, base);
    } catch (e) { console.warn('save corrupt', e); return newSave(); }
  },
  write() {
    if (this.wiped) return;
    S.lastSeen = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }
    // TODO(native): Cloud save — Capacitor Preferences / Play Games Saved Games / iCloud KVS
  },
  reset() { this.wiped = true; localStorage.removeItem(SAVE_KEY); location.reload(); },
};
let S = Save.load();
