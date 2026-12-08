import { ACTION_TYPES, GAME_STATE, gameReducer, initialState } from './reducer.js';
import { attackDamage, blockAmount } from './rules.js';
import { createRng } from './rng.js';
import { cardsData } from '../data/cards.js';

const cardById = (id) => cardsData.find((c) => c.id === id);

/**
 * 無頭自我對戰用的兩種玩家：
 * - strong：看敵人意圖決定先擋還是先打，避開激怒時出技能，挑獎勵依稀有度。
 * - weak：隨機出得起的牌，隨機挑獎勵。
 * 兩者都只讀玩家看得到的資訊（手牌、能量、敵人意圖與狀態），不讀抽牌堆順序或亂數狀態。
 */

const incomingDamage = (state) => {
  const { intent } = state.currentEnemy;
  if (intent?.damage === undefined) return 0;
  return attackDamage(intent.damage, state.currentEnemy, state.player) * (intent.hits ?? 1);
};

const cardDamage = (card, state) => {
  if (card.type !== 'attack') return 0;
  const base = card.effect === 'dynamic' ? state.player[card.dynamicStat] ?? 0 : card.value;
  return attackDamage(base, state.player, state.currentEnemy);
};

const cardBlock = (card, state) => (card.effect === 'block' ? blockAmount(card.value, state.player) : 0);

const scoreCard = (card, state) => {
  const enemy = state.currentEnemy;
  const need = incomingDamage(state) - state.player.block;
  const lethal = cardDamage(card, state) >= enemy.currentHealth + enemy.block;
  if (lethal) return 1000;
  if (card.type === 'status') return 1;
  if (card.type === 'power') return 120;
  if (card.type === 'skill' && enemy.enrage > 0 && need < 10) return -1;
  if (card.effect === 'vulnerable' && !(enemy.vulnerable > 0)) return 110;
  if (card.effect === 'block') return need > 0 ? 60 + Math.min(need, cardBlock(card, state)) : 2;
  if (card.effect === 'channel' && card.type === 'skill') return 45;
  if (card.effect === 'evoke') return (state.player.orbs ?? []).length > 0 ? 55 : -1;
  if (card.effect === 'dynamic') return state.player.block > 0 ? 30 + cardDamage(card, state) : -1;
  return 30 + cardDamage(card, state) + (card.energy === 0 ? 20 : 0);
};

const RARITY_RANK = { rare: 3, uncommon: 2, common: 1, basic: 0 };

export const strong = {
  chooseCard: (state) => {
    const options = state.hand
      .filter((card) => card.energy <= state.energy)
      .map((card) => ({ card, score: scoreCard(card, state) }))
      .filter((o) => o.score > 0)
      .sort((a, b) => b.score - a.score);
    return options[0]?.card ?? null;
  },
  chooseReward: (choices) => [...choices].sort((a, b) => (RARITY_RANK[cardById(b).rarity] ?? 0) - (RARITY_RANK[cardById(a).rarity] ?? 0))[0]
};

const makeWeak = (rng) => ({
  chooseCard: (state) => {
    const playable = state.hand.filter((card) => card.energy <= state.energy);
    if (playable.length === 0 || rng.chance(0.15)) return null;
    return rng.pick(playable);
  },
  chooseReward: (choices) => rng.pick(choices)
});

/**
 * 跑一整局，回傳結果與過程統計。
 * onStep 在每個 action 之後收到新狀態，測試用來檢查不變量。
 * @param {{ seed: number, characterId: string, bot: 'strong' | 'weak', maxActions?: number, onStep?: (state: object) => void }} options
 */
export const playRun = ({ seed, characterId, bot, maxActions = 5000, onStep = () => {} }) => {
  const botRng = createRng(seed ^ 0x9e3779b9);
  const player = bot === 'strong' ? strong : makeWeak(botRng);
  let state = gameReducer(initialState, { type: ACTION_TYPES.SELECT_CHARACTER, payload: characterId });
  state = gameReducer(state, { type: ACTION_TYPES.START_GAME, payload: { seed } });

  const cardsPlayed = {};
  let turns = 0;
  let actions = 0;
  let cardsThisTurn = 0;
  const turnsPerCombat = [];

  while (actions < maxActions) {
    actions += 1;
    if (actions > 1) onStep(state);
    if (state.gameState === GAME_STATE.COMBAT) {
      const card = cardsThisTurn < 20 ? player.chooseCard(state) : null;
      if (card) {
        cardsPlayed[card.id] = (cardsPlayed[card.id] ?? 0) + 1;
        cardsThisTurn += 1;
        state = gameReducer(state, { type: ACTION_TYPES.PLAY_CARD, payload: card });
      } else {
        turns += 1;
        cardsThisTurn = 0;
        state = [ACTION_TYPES.END_TURN, ACTION_TYPES.ENEMY_ACTION, ACTION_TYPES.START_PLAYER_TURN]
          .reduce((s, type) => (s.gameState === GAME_STATE.COMBAT ? gameReducer(s, { type }) : s), state);
      }
      if (state.gameState !== GAME_STATE.COMBAT) turnsPerCombat.push(state.turn);
    } else if (state.gameState === GAME_STATE.VICTORY) {
      const choice = player.chooseReward(state.reward.cardChoices);
      if (choice) state = gameReducer(state, { type: ACTION_TYPES.CHOOSE_REWARD_CARD, payload: choice });
      state = gameReducer(state, { type: ACTION_TYPES.CONTINUE_ADVENTURE });
    } else if (state.gameState === GAME_STATE.REST) {
      state = gameReducer(state, { type: ACTION_TYPES.REST });
    } else {
      break;
    }
  }

  return {
    won: state.gameState === GAME_STATE.CLEARED,
    floor: state.floor,
    turns,
    turnsPerCombat,
    cardsPlayed,
    hp: state.player.currentHealth,
    finalState: state
  };
};
