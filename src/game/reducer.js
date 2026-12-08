import { charactersData } from '../data/characters.js';
import { cardsData } from '../data/cards.js';
import { enemiesByDifficulty } from '../data/enemies.js';
import { HAND_SIZE, MAX_ENERGY, absorbDamage, attackDamage, tickDebuffs } from './rules.js';
import { channelOrb, triggerPassives } from './orbs.js';
import { applyCard, triggerPoison } from './cardEffects.js';
import { createReward } from './rewards.js';
import { createRng, randomSeed } from './rng.js';
import { afterMove, reactToHpLoss, rollIntent, spawnEnemy } from './enemyMoves.js';
import { relicOf } from './relics.js';

export const GAME_STATE = {
  START: 'start',
  COMBAT: 'combat',
  VICTORY: 'victory',
  REST: 'rest',
  GAME_OVER: 'game_over',
  CLEARED: 'cleared'
};

export const ACTION_TYPES = {
  INIT_GAME: 'INIT_GAME',
  SELECT_CHARACTER: 'SELECT_CHARACTER',
  START_GAME: 'START_GAME',
  PLAY_CARD: 'PLAY_CARD',
  END_TURN: 'END_TURN',
  ENEMY_ACTION: 'ENEMY_ACTION',
  START_PLAYER_TURN: 'START_PLAYER_TURN',
  CHOOSE_REWARD_CARD: 'CHOOSE_REWARD_CARD',
  CONTINUE_ADVENTURE: 'CONTINUE_ADVENTURE',
  REST: 'REST'
};

/** 一局十一層：普通戰鬥為主，第 5 層精英、第 7 與 10 層營火、第 11 層首領。 */
export const FLOOR_PLAN = ['easy', 'easy', 'easy', 'easy', 'elite', 'easy', 'rest', 'easy', 'easy', 'rest', 'boss'];
export const REST_HEAL_RATIO = 0.3;

export const initialState = {
  gameState: GAME_STATE.START,
  seed: null,
  rng: 0,
  nextCardId: 1,
  nextLogId: 1,
  player: null,
  selectedCharacterId: null,
  energy: 0,
  maxEnergy: MAX_ENERGY,
  deck: [],
  hand: [],
  drawPile: [],
  discardPile: [],
  exhaustPile: [],
  currentEnemy: null,
  lastEnemyId: null,
  turn: 0,
  isPlayerTurn: true,
  combatLog: [],
  floor: 0,
  gold: 0,
  reward: null
};

/** 畫面只需要各牌堆張數；本機與大廳模式都用這個形狀。 */
export const pileCounts = ({ deck = [], drawPile = [], discardPile = [], exhaustPile = [] }) => ({
  deck: deck.length,
  draw: drawPile.length,
  discard: discardPile.length,
  exhaust: exhaustPile.length
});

/** 用 state.rng 建產生器執行 fn，再把用過的亂數狀態寫回 fn 回傳的狀態。 */
const withRng = (state, fn) => {
  const rng = createRng(state.rng);
  const next = fn(rng);
  return { ...next, rng: rng.state() };
};

/** 紀錄最新的在最前面；messages 依發生順序傳入。 */
const appendLog = (state, messages) => {
  const entries = messages.map((message, i) => ({ id: state.nextLogId + i, turn: state.turn, message }));
  return {
    ...state,
    combatLog: [...entries.reverse(), ...state.combatLog],
    nextLogId: state.nextLogId + messages.length
  };
};

const newCards = (state, cardIds) => ({
  cards: cardIds.map((cardId, i) => ({ ...cardsData.find((c) => c.id === cardId), instanceId: `c${state.nextCardId + i}` })),
  nextCardId: state.nextCardId + cardIds.length
});

const drawCards = (state, count) => withRng(state, (rng) => {
  let hand = [...state.hand];
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  for (let i = 0; i < count; i += 1) {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) break;
      drawPile = rng.shuffle(discardPile);
      discardPile = [];
    }
    hand = [...hand, drawPile[0]];
    drawPile = drawPile.slice(1);
  }
  return { ...state, hand, drawPile, discardPile };
});

const inCombat = (state) => state.gameState === GAME_STATE.COMBAT && state.currentEnemy !== null;

const selectCharacter = (state, characterId) => {
  if (state.gameState !== GAME_STATE.START) return state;
  const character = charactersData.find((c) => c.id === characterId);
  if (!character) return state;
  const { cards, nextCardId } = newCards(initialState, character.startingDeck);
  return {
    ...initialState,
    selectedCharacterId: characterId,
    player: {
      ...character,
      currentHealth: character.maxHealth,
      block: 0,
      vulnerable: 0,
      weak: 0,
      strength: 0,
      dexterity: 0,
      blockNextTurn: 0,
      orbSlots: character.orbSlots ?? 0,
      orbs: []
    },
    deck: cards,
    nextCardId
  };
};

const COMBAT_LABEL = { easy: '戰鬥', elite: '精英戰', boss: '首領戰' };

// 每場戰鬥重設格擋、狀態、力量、敏捷與充能球；生命值沿用上一場。
const startCombat = (state, floor, difficulty) => {
  const setup = withRng(state, (rng) => {
    const pool = enemiesByDifficulty(difficulty);
    const fresh = pool.filter((e) => e.id !== state.lastEnemyId);
    const data = rng.pick(fresh.length > 0 ? fresh : pool);
    return {
      ...state,
      gameState: GAME_STATE.COMBAT,
      player: { ...state.player, block: 0, vulnerable: 0, weak: 0, strength: 0, dexterity: 0, blockNextTurn: 0, orbs: [] },
      currentEnemy: spawnEnemy(data, rng),
      lastEnemyId: data.id,
      drawPile: rng.shuffle(state.deck),
      hand: [],
      discardPile: [],
      exhaustPile: [],
      energy: state.maxEnergy,
      turn: 1,
      isPlayerTurn: true,
      floor,
      reward: null,
      combatLog: []
    };
  });

  const relic = relicOf(setup.player);
  let combat = { player: setup.player, enemy: setup.currentEnemy, messages: [`第 ${floor} 層${COMBAT_LABEL[difficulty]}開始！對戰 ${setup.currentEnemy.name}`] };
  if (relic?.channelOnStart) combat = channelOrb(combat, relic.channelOnStart);
  const drawn = drawCards({ ...setup, player: combat.player, currentEnemy: combat.enemy }, HAND_SIZE + (relic?.firstTurnDraw ?? 0));
  return appendLog(drawn, relic?.firstTurnDraw ? [...combat.messages, `${relic.name}：多抽 ${relic.firstTurnDraw} 張牌`] : combat.messages);
};

const startFloor = (state, floor) => {
  const kind = FLOOR_PLAN[floor - 1];
  if (kind !== 'rest') return startCombat(state, floor, kind);
  return appendLog({
    ...state,
    gameState: GAME_STATE.REST,
    floor,
    currentEnemy: null,
    reward: null,
    hand: [],
    drawPile: [],
    discardPile: [],
    exhaustPile: [],
    combatLog: []
  }, [`第 ${floor} 層：營火`]);
};

const startGame = (state, payload) => {
  if (state.gameState !== GAME_STATE.START || !state.player) return state;
  const seed = Number.isInteger(payload?.seed) ? payload.seed >>> 0 : randomSeed();
  return startFloor({ ...state, seed, rng: seed, gold: 0 }, 1);
};

const finishCombat = (state, messages) => withRng(state, (rng) => {
  const enemy = state.currentEnemy;
  const relic = relicOf(state.player);
  const heal = relic?.healOnVictory ?? 0;
  const healed = Math.min(state.player.maxHealth, state.player.currentHealth + heal) - state.player.currentHealth;
  const player = { ...state.player, currentHealth: state.player.currentHealth + healed, block: 0, orbs: [] };
  const reward = createReward(rng, player.id, enemy.difficulty);
  const relicMessage = healed > 0 ? [`${relic.name}：回復 ${healed} 點生命`] : [];
  const cleared = enemy.difficulty === 'boss';
  return appendLog({
    ...state,
    player,
    gameState: cleared ? GAME_STATE.CLEARED : GAME_STATE.VICTORY,
    gold: state.gold + reward.gold,
    reward: cleared ? { ...reward, cardChoices: [] } : reward,
    isPlayerTurn: true
  }, [...messages, `戰鬥勝利！擊敗了 ${enemy.name}`, ...relicMessage, ...(cleared ? ['你登上了塔頂！'] : [])]);
});

/** 一個動作結束後判定勝負：敵人倒下就結算，玩家倒下就結束這局。 */
const settle = (next, messages) => {
  if (next.currentEnemy.currentHealth <= 0) return finishCombat(next, messages);
  const logged = appendLog(next, messages);
  return next.player.currentHealth <= 0 ? { ...logged, gameState: GAME_STATE.GAME_OVER } : logged;
};

const enemyReactsToCard = (player, before, enemy, card) => {
  const reaction = reactToHpLoss(before, enemy, { isAttack: card.type === 'attack' });
  let nextEnemy = reaction.enemy;
  let nextPlayer = player;
  const messages = [...reaction.messages];
  if (card.type === 'skill' && nextEnemy.enrage > 0) {
    nextEnemy = { ...nextEnemy, strength: nextEnemy.strength + nextEnemy.enrage };
    messages.push(`${nextEnemy.name} 被激怒，獲得 ${nextEnemy.enrage} 點力量`);
  }
  if (card.type === 'attack' && nextEnemy.sharpHide > 0 && nextEnemy.currentHealth > 0) {
    nextPlayer = absorbDamage(nextPlayer, nextEnemy.sharpHide);
    messages.push(`尖刺反彈 ${nextEnemy.sharpHide} 點傷害`);
  }
  return { player: nextPlayer, enemy: nextEnemy, messages };
};

const playCard = (state, card) => {
  if (!inCombat(state) || !state.isPlayerTurn || !card) return state;
  if (!state.hand.some((c) => c.instanceId === card.instanceId)) return state;
  if (state.energy < card.energy) return state;

  const used = applyCard(state.player, state.currentEnemy, card);
  const reacted = enemyReactsToCard(used.player, state.currentEnemy, used.enemy, card);
  const copy = card.effect === 'copy' ? newCards(state, [card.id]) : { cards: [], nextCardId: state.nextCardId };
  const removed = card.type === 'power' || card.exhaust;
  const next = {
    ...state,
    nextCardId: copy.nextCardId,
    player: reacted.player,
    currentEnemy: reacted.enemy,
    hand: state.hand.filter((c) => c.instanceId !== card.instanceId),
    energy: state.energy - card.energy,
    discardPile: removed ? [...state.discardPile, ...copy.cards] : [...state.discardPile, card, ...copy.cards],
    exhaustPile: removed ? [...state.exhaustPile, card] : state.exhaustPile
  };
  return settle(next, [...used.messages, ...reacted.messages]);
};

const endTurn = (state) => {
  if (!inCombat(state) || !state.isPlayerTurn) return state;
  const passives = triggerPassives({ player: state.player, enemy: state.currentEnemy, messages: ['玩家結束回合'] });
  const reaction = reactToHpLoss(state.currentEnemy, passives.enemy, { isAttack: false });
  return settle({
    ...state,
    player: passives.player,
    currentEnemy: reaction.enemy,
    isPlayerTurn: false,
    hand: [],
    discardPile: [...state.discardPile, ...state.hand]
  }, [...passives.messages, ...reaction.messages]);
};

const STATUS_LABEL = { weak: '虛弱', vulnerable: '易傷' };

/** 執行敵人意圖，回傳 { player, enemy, messages, slimed }。 */
export const resolveIntent = (player, enemy) => {
  const intent = enemy.intent ?? {};
  let p = player;
  let e = enemy;
  const messages = [];

  if (intent.damage !== undefined) {
    const hits = intent.hits ?? 1;
    const damage = attackDamage(intent.damage, e, p);
    let blocked = 0;
    for (let i = 0; i < hits && p.currentHealth > 0; i += 1) {
      blocked += Math.min(p.block, damage);
      p = absorbDamage(p, damage);
    }
    const total = hits > 1 ? `${damage}×${hits} 點傷害` : `${damage} 點傷害`;
    messages.push(`${e.name} 使用${intent.name}，造成 ${total}${blocked > 0 ? `（${blocked} 點被格擋）` : ''}`);
  } else if (intent.id === 'sleep') {
    messages.push(`${e.name} 正在沉睡`);
  } else if (intent.id === 'stun') {
    messages.push(`${e.name} 暈眩中，無法行動`);
  } else {
    messages.push(`${e.name} 使用${intent.name}`);
  }

  if (intent.block) {
    e = { ...e, block: e.block + intent.block };
    messages.push(`${e.name} 獲得 ${intent.block} 點格擋`);
  }
  if (intent.strength) {
    e = { ...e, strength: e.strength + intent.strength };
    messages.push(`${e.name} 獲得 ${intent.strength} 點力量`);
  }
  if (intent.ritual) {
    e = { ...e, ritual: (e.ritual ?? 0) + intent.ritual };
    messages.push(`${e.name} 獲得儀式：每回合結束獲得 ${intent.ritual} 點力量`);
  }
  if (intent.enrage) {
    e = { ...e, enrage: intent.enrage };
    messages.push(`${e.name} 進入激怒：你每使用一張技能，它獲得 ${intent.enrage} 點力量`);
  }
  if (intent.sharpHide) {
    e = { ...e, sharpHide: intent.sharpHide };
    messages.push(`${e.name} 長出尖刺：你每使用一張攻擊，受到 ${intent.sharpHide} 點傷害`);
  }
  ['weak', 'vulnerable'].forEach((key) => {
    if (!intent[key]) return;
    p = { ...p, [key]: (p[key] ?? 0) + intent[key] };
    messages.push(`玩家獲得 ${intent[key]} 層${STATUS_LABEL[key]}`);
  });
  if (intent.playerStrength) {
    p = { ...p, strength: p.strength + intent.playerStrength };
    messages.push(`玩家失去 ${-intent.playerStrength} 點力量`);
  }
  if (intent.playerDexterity) {
    p = { ...p, dexterity: p.dexterity + intent.playerDexterity };
    messages.push(`玩家失去 ${-intent.playerDexterity} 點敏捷`);
  }
  if (intent.slimed) messages.push(`${intent.slimed} 張黏液被塞進你的棄牌堆`);

  return { player: p, enemy: e, messages, slimed: intent.slimed ?? 0 };
};

/** 回合結束時減少 1 層虛弱與易傷；本回合由敵人剛施加的那一次不算（原作 justApplied）。 */
const tickPlayerDebuffs = (before, after) => ({
  ...after,
  weak: before.weak > 0 ? Math.max(0, after.weak - 1) : after.weak,
  vulnerable: before.vulnerable > 0 ? Math.max(0, after.vulnerable - 1) : after.vulnerable
});

const enemyTurnEnd = (enemy, intent) => {
  let next = enemy;
  const messages = [];
  if (next.asleep && next.metallicize > 0) {
    next = { ...next, block: next.block + next.metallicize };
    messages.push(`${next.name} 的金屬化：獲得 ${next.metallicize} 點格擋`);
  }
  if (next.ritual > 0 && intent.id !== 'incantation') {
    next = { ...next, strength: next.strength + next.ritual };
    messages.push(`${next.name} 的儀式：獲得 ${next.ritual} 點力量`);
  }
  return { enemy: tickDebuffs(next), messages };
};

const enemyAction = (state) => {
  if (!inCombat(state) || state.isPlayerTurn) return state;
  const unblocked = { ...state.currentEnemy, block: 0 };
  const poisoned = triggerPoison(unblocked);
  const woken = reactToHpLoss(unblocked, poisoned.enemy, { isAttack: false });
  if (woken.enemy.currentHealth <= 0) {
    return settle({ ...state, currentEnemy: woken.enemy }, poisoned.messages);
  }
  const acted = resolveIntent(state.player, woken.enemy);
  const ended = enemyTurnEnd(afterMove(acted.enemy), woken.enemy.intent ?? {});
  const slimed = newCards(state, Array(acted.slimed).fill('slimed'));
  const player = tickPlayerDebuffs(state.player, acted.player);
  const next = appendLog({
    ...state,
    nextCardId: slimed.nextCardId,
    player,
    currentEnemy: ended.enemy,
    discardPile: [...state.discardPile, ...slimed.cards]
  }, [...poisoned.messages, ...woken.messages, ...acted.messages, ...ended.messages]);
  return player.currentHealth <= 0 ? { ...next, gameState: GAME_STATE.GAME_OVER } : next;
};

const startPlayerTurn = (state) => {
  if (!inCombat(state) || state.isPlayerTurn) return state;
  const { blockNextTurn = 0 } = state.player;
  const rolled = withRng(state, (rng) => ({
    ...state,
    player: { ...state.player, block: blockNextTurn, blockNextTurn: 0 },
    currentEnemy: rollIntent(state.currentEnemy, rng),
    energy: state.maxEnergy,
    turn: state.turn + 1,
    isPlayerTurn: true
  }));
  const drawn = drawCards(rolled, HAND_SIZE);
  return blockNextTurn > 0 ? appendLog(drawn, [`獲得上回合保留的 ${blockNextTurn} 點格擋`]) : drawn;
};

const chooseRewardCard = (state, cardId) => {
  const { reward } = state;
  if (state.gameState !== GAME_STATE.VICTORY || !reward || reward.pickedCardId) return state;
  if (!reward.cardChoices.includes(cardId)) return state;
  const { cards, nextCardId } = newCards(state, [cardId]);
  return { ...state, nextCardId, deck: [...state.deck, ...cards], reward: { ...reward, pickedCardId: cardId } };
};

const continueAdventure = (state) => {
  if (state.gameState !== GAME_STATE.VICTORY) return state;
  return startFloor(state, state.floor + 1);
};

const rest = (state) => {
  if (state.gameState !== GAME_STATE.REST) return state;
  const { player } = state;
  const healed = Math.min(player.maxHealth, player.currentHealth + Math.floor(player.maxHealth * REST_HEAL_RATIO)) - player.currentHealth;
  return startFloor({ ...state, player: { ...player, currentHealth: player.currentHealth + healed } }, state.floor + 1);
};

export const gameReducer = (state, action) => {
  switch (action.type) {
    case ACTION_TYPES.INIT_GAME:
      return initialState;
    case ACTION_TYPES.SELECT_CHARACTER:
      return selectCharacter(state, action.payload);
    case ACTION_TYPES.START_GAME:
      return startGame(state, action.payload);
    case ACTION_TYPES.PLAY_CARD:
      return playCard(state, action.payload);
    case ACTION_TYPES.END_TURN:
      return endTurn(state);
    case ACTION_TYPES.ENEMY_ACTION:
      return enemyAction(state);
    case ACTION_TYPES.START_PLAYER_TURN:
      return startPlayerTurn(state);
    case ACTION_TYPES.CHOOSE_REWARD_CARD:
      return chooseRewardCard(state, action.payload);
    case ACTION_TYPES.CONTINUE_ADVENTURE:
      return continueAdventure(state);
    case ACTION_TYPES.REST:
      return rest(state);
    default:
      return state;
  }
};
