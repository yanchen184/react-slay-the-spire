/**
 * 敵人招式（原作第一幕、進階 0）。
 * 每個招式是一個意圖物件，欄位只描述效果：damage×hits、block、strength、ritual、enrage、sharpHide、
 * weak/vulnerable（給玩家）、playerStrength/playerDexterity（玩家增減）、slimed（塞進玩家棄牌堆的張數）。
 * 招式選擇照原作 getMove(num)：num 為 0–99 的亂數，搭配招式歷史避免連續重複。
 */
export const MOVES = {
  jaw_worm: {
    chomp: { id: 'chomp', name: '啃咬', damage: 11 },
    thrash: { id: 'thrash', name: '猛撞', damage: 7, block: 5 },
    bellow: { id: 'bellow', name: '咆哮', strength: 3, block: 6 }
  },
  cultist: {
    incantation: { id: 'incantation', name: '咒語', ritual: 3 },
    dark_strike: { id: 'dark_strike', name: '黑暗打擊', damage: 6 }
  },
  louse: {
    bite: { id: 'bite', name: '咬', damage: 0 },
    grow: { id: 'grow', name: '成長', strength: 3 }
  },
  acid_slime: {
    spit: { id: 'spit', name: '腐蝕吐息', damage: 7, slimed: 1 },
    tackle: { id: 'tackle', name: '衝撞', damage: 10 },
    lick: { id: 'lick', name: '舔舐', weak: 1 }
  },
  gremlin_nob: {
    bellow: { id: 'bellow', name: '怒吼', enrage: 2 },
    rush: { id: 'rush', name: '猛衝', damage: 14 },
    skull_bash: { id: 'skull_bash', name: '碎顱', damage: 6, vulnerable: 2 }
  },
  lagavulin: {
    sleep: { id: 'sleep', name: '沉睡' },
    stun: { id: 'stun', name: '暈眩' },
    attack: { id: 'attack', name: '重擊', damage: 18 },
    siphon_soul: { id: 'siphon_soul', name: '吸取靈魂', playerStrength: -1, playerDexterity: -1 }
  },
  guardian: {
    charge_up: { id: 'charge_up', name: '充能', block: 9 },
    fierce_bash: { id: 'fierce_bash', name: '猛烈重擊', damage: 32 },
    vent_steam: { id: 'vent_steam', name: '排放蒸氣', weak: 2, vulnerable: 2 },
    whirlwind: { id: 'whirlwind', name: '旋風', damage: 5, hits: 4 },
    close_up: { id: 'close_up', name: '閉合', sharpHide: 3 },
    roll_attack: { id: 'roll_attack', name: '翻滾攻擊', damage: 9 },
    twin_slam: { id: 'twin_slam', name: '雙重猛擊', damage: 8, hits: 2 }
  }
};

export const GUARDIAN_MODE_SHIFT = 30;
export const GUARDIAN_MODE_SHIFT_STEP = 10;
export const GUARDIAN_DEFENSIVE_BLOCK = 20;
export const LAGAVULIN_METALLICIZE = 8;
export const LAGAVULIN_IDLE_TURNS = 3;
export const LOUSE_BITE = [5, 7];
export const LOUSE_CURL_UP = [3, 7];

const last = (history, id) => history[history.length - 1] === id;
const lastTwo = (history, id) => history.length >= 2 && last(history, id) && history[history.length - 2] === id;

const chooseMove = {
  jaw_worm: (enemy, rng) => {
    const h = enemy.moveHistory;
    if (h.length === 0) return 'chomp';
    const num = rng.int(0, 99);
    if (num < 25) return last(h, 'chomp') ? (rng.chance(0.5625) ? 'bellow' : 'thrash') : 'chomp';
    if (num < 55) return lastTwo(h, 'thrash') ? (rng.chance(0.357) ? 'chomp' : 'bellow') : 'thrash';
    return last(h, 'bellow') ? (rng.chance(0.416) ? 'chomp' : 'thrash') : 'bellow';
  },
  cultist: (enemy) => (enemy.moveHistory.length === 0 ? 'incantation' : 'dark_strike'),
  louse: (enemy, rng) => {
    const h = enemy.moveHistory;
    const num = rng.int(0, 99);
    if (num < 25) return lastTwo(h, 'grow') ? 'bite' : 'grow';
    return lastTwo(h, 'bite') ? 'grow' : 'bite';
  },
  acid_slime: (enemy, rng) => {
    const h = enemy.moveHistory;
    const num = rng.int(0, 99);
    if (num < 30) {
      if (!lastTwo(h, 'spit')) return 'spit';
      return rng.chance(0.5) ? 'tackle' : 'lick';
    }
    if (num < 70) {
      if (!last(h, 'tackle')) return 'tackle';
      return rng.chance(0.4) ? 'spit' : 'lick';
    }
    if (!lastTwo(h, 'lick')) return 'lick';
    return rng.chance(0.4) ? 'spit' : 'tackle';
  },
  gremlin_nob: (enemy, rng) => {
    const h = enemy.moveHistory;
    if (h.length === 0) return 'bellow';
    const num = rng.int(0, 99);
    if (num < 33) return 'skull_bash';
    return lastTwo(h, 'rush') ? 'skull_bash' : 'rush';
  },
  lagavulin: (enemy) => {
    if (enemy.asleep) return 'sleep';
    return lastTwo(enemy.moveHistory, 'attack') ? 'siphon_soul' : 'attack';
  },
  guardian: (enemy) => {
    const h = enemy.moveHistory;
    if (enemy.mode === 'defensive') {
      if (last(h, 'close_up')) return 'roll_attack';
      if (last(h, 'roll_attack')) return 'twin_slam';
      return 'close_up';
    }
    const after = { charge_up: 'fierce_bash', fierce_bash: 'vent_steam', vent_steam: 'whirlwind', whirlwind: 'charge_up', twin_slam: 'whirlwind' };
    return after[h[h.length - 1]] ?? 'charge_up';
  }
};

const intentFor = (enemy, moveId) => {
  const move = MOVES[enemy.id][moveId];
  if (enemy.id === 'louse' && moveId === 'bite') return { ...move, damage: enemy.biteDamage };
  return move;
};

/** 依招式歷史挑下一招，回傳帶著新意圖的敵人。 */
export const rollIntent = (enemy, rng) => ({ ...enemy, intent: intentFor(enemy, chooseMove[enemy.id](enemy, rng)) });

/** 戰鬥開始時建立敵人：生命值在原作區間內擲骰，各敵人的開場狀態一併設好。 */
export const spawnEnemy = (data, rng) => {
  const hp = rng.int(data.hp[0], data.hp[1]);
  const base = {
    id: data.id,
    name: data.name,
    description: data.description,
    difficulty: data.difficulty,
    maxHealth: hp,
    currentHealth: hp,
    block: 0,
    strength: 0,
    vulnerable: 0,
    weak: 0,
    poison: 0,
    moveHistory: []
  };
  const extra = {
    louse: () => ({ biteDamage: rng.int(...LOUSE_BITE), curlUp: rng.int(...LOUSE_CURL_UP) }),
    lagavulin: () => ({ asleep: true, idleTurns: 0, metallicize: LAGAVULIN_METALLICIZE, block: LAGAVULIN_METALLICIZE }),
    guardian: () => ({ mode: 'offensive', damageTaken: 0, modeShiftThreshold: GUARDIAN_MODE_SHIFT, sharpHide: 0 })
  }[data.id];
  return rollIntent({ ...base, ...(extra ? extra() : {}) }, rng);
};

/**
 * 敵人掉血後的被動反應。before/after 是同一個敵人受擊前後；isAttack 表示來源是玩家的攻擊牌。
 * 回傳 { enemy, messages }。
 */
export const reactToHpLoss = (before, after, { isAttack }) => {
  const lost = before.currentHealth - after.currentHealth;
  if (lost <= 0 || after.currentHealth <= 0) return { enemy: after, messages: [] };

  if (after.id === 'louse' && isAttack && after.curlUp > 0) {
    return {
      enemy: { ...after, block: after.block + after.curlUp, curlUp: 0 },
      messages: [`${after.name} 蜷起身子，獲得 ${after.curlUp} 點格擋`]
    };
  }
  if (after.id === 'lagavulin' && after.asleep) {
    return {
      enemy: { ...after, asleep: false, metallicize: 0, intent: MOVES.lagavulin.stun },
      messages: [`${after.name} 被打醒了，這回合陷入暈眩`]
    };
  }
  if (after.id === 'guardian' && after.mode === 'offensive') {
    const damageTaken = after.damageTaken + lost;
    if (damageTaken < after.modeShiftThreshold) return { enemy: { ...after, damageTaken }, messages: [] };
    return {
      enemy: {
        ...after,
        mode: 'defensive',
        damageTaken: 0,
        modeShiftThreshold: after.modeShiftThreshold + GUARDIAN_MODE_SHIFT_STEP,
        block: after.block + GUARDIAN_DEFENSIVE_BLOCK,
        intent: MOVES.guardian.close_up
      },
      messages: [`${after.name} 切換為防禦形態，獲得 ${GUARDIAN_DEFENSIVE_BLOCK} 點格擋`]
    };
  }
  return { enemy: after, messages: [] };
};

/** 招式執行後敵人自身的狀態變化（招式歷史、沉睡計數、形態切換）。 */
export const afterMove = (enemy) => {
  const moveId = enemy.intent?.id;
  let next = { ...enemy, moveHistory: [...enemy.moveHistory, moveId].slice(-3) };
  if (next.id === 'lagavulin' && moveId === 'sleep') {
    const idleTurns = next.idleTurns + 1;
    next = idleTurns >= LAGAVULIN_IDLE_TURNS
      ? { ...next, idleTurns, asleep: false, metallicize: 0 }
      : { ...next, idleTurns };
  }
  if (next.id === 'guardian' && moveId === 'twin_slam') {
    next = { ...next, mode: 'offensive', sharpHide: 0, damageTaken: 0 };
  }
  return next;
};

/** 給畫面用的意圖分類：有傷害就是攻擊，否則依效果分成防禦、增益、減益、睡眠。 */
export const intentKinds = (intent) => {
  if (!intent) return [];
  const kinds = [];
  if (intent.damage !== undefined) kinds.push('attack');
  if (intent.block) kinds.push('defend');
  if (intent.strength || intent.ritual || intent.enrage || intent.sharpHide) kinds.push('buff');
  if (intent.weak || intent.vulnerable || intent.playerStrength || intent.playerDexterity || intent.slimed) kinds.push('debuff');
  if (intent.id === 'sleep') kinds.push('sleep');
  if (intent.id === 'stun') kinds.push('stun');
  return kinds;
};
