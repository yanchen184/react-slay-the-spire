import { charactersData } from '../data/characters.js';
import { cardsData } from '../data/cards.js';
import { firstCombatEnemies } from '../data/enemies.js';
import { v4 as uuidv4 } from 'uuid';
import { ENEMY_BUFF_STRENGTH, HAND_SIZE, absorbDamage, enemyAttackDamage, tickDebuffs } from './rules.js';
import { triggerPassives } from './orbs.js';
import { applyCard, triggerPoison } from './cardEffects.js';
import { createReward } from './rewards.js';

export const GAME_STATE = {
  START: 'start',
  COMBAT: 'combat',
  GAME_OVER: 'game_over',
  VICTORY: 'victory'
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
  CONTINUE_ADVENTURE: 'CONTINUE_ADVENTURE'
};

export const initialState = {
  gameState: GAME_STATE.START,
  player: null,
  selectedCharacterId: null,
  energy: 0,
  maxEnergy: 3,
  deck: [],
  hand: [],
  drawPile: [],
  discardPile: [],
  currentEnemy: null,
  turn: 0,
  isPlayerTurn: true,
  combatLog: [],
  floor: 0,
  gold: 0,
  reward: null
};

const shuffle = (cards) => [...cards].sort(() => Math.random() - 0.5);

// 紀錄最新的在最前面；messages 依發生順序傳入。
const log = (state, ...messages) => [
  ...[...messages].reverse().map((message) => ({ message, timestamp: Date.now() })),
  ...state.combatLog
];

const rollIntent = (enemy) => {
  const types = ['attack', 'defend', 'buff'];
  const type = types[Math.floor(Math.random() * types.length)];
  let value = 0;
  if (type === 'attack') value = Math.floor(enemy.damage * (0.8 + Math.random() * 0.4));
  if (type === 'defend') value = Math.floor(5 + Math.random() * 5);
  return { ...enemy, intent: { type, value } };
};

const drawCards = (state, count) => {
  let hand = [...state.hand];
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];

  for (let i = 0; i < count; i += 1) {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) break;
      drawPile = shuffle(discardPile);
      discardPile = [];
    }
    hand = [...hand, drawPile[0]];
    drawPile = drawPile.slice(1);
  }

  return { ...state, hand, drawPile, discardPile };
};

const inCombat = (state) => state.gameState === GAME_STATE.COMBAT && state.currentEnemy !== null;

const createCardInstance = (cardId) => ({
  ...cardsData.find((card) => card.id === cardId),
  instanceId: uuidv4()
});

const selectCharacter = (state, characterId) => {
  const character = charactersData.find((c) => c.id === characterId);
  if (!character) return state;
  return {
    ...state,
    selectedCharacterId: characterId,
    player: {
      ...character,
      currentHealth: character.maxHealth,
      block: 0,
      vulnerable: 0,
      weak: 0,
      strength: 0,
      drawNextTurn: 0,
      orbSlots: character.orbSlots ?? 0,
      orbs: []
    },
    deck: character.startingDeck.map(createCardInstance)
  };
};

// 每場戰鬥重設格擋、狀態、力量與充能球；生命值沿用上一場。
const startCombat = (state, floor) => {
  const picked = firstCombatEnemies[Math.floor(Math.random() * firstCombatEnemies.length)];
  const drawPile = shuffle(state.deck);
  const enemy = rollIntent({ ...picked, block: 0, vulnerable: 0, weak: 0, poison: 0, strength: 0 });

  return drawCards({
    ...state,
    gameState: GAME_STATE.COMBAT,
    player: { ...state.player, block: 0, vulnerable: 0, weak: 0, strength: 0, drawNextTurn: 0, orbs: [] },
    currentEnemy: enemy,
    drawPile,
    hand: [],
    discardPile: [],
    energy: state.maxEnergy,
    turn: 1,
    isPlayerTurn: true,
    floor,
    reward: null,
    combatLog: [{ message: `第 ${floor} 層戰鬥開始！對戰 ${enemy.name}`, timestamp: Date.now() }]
  }, HAND_SIZE);
};

const startGame = (state) => {
  if (!state.player) return state;
  return startCombat({ ...state, gold: 0 }, 1);
};

const withVictoryCheck = (state, next, messages) => {
  const enemy = next.currentEnemy;
  if (enemy.currentHealth > 0) return { ...next, combatLog: log(state, ...messages) };
  const reward = createReward(next.player);
  return {
    ...next,
    gameState: GAME_STATE.VICTORY,
    gold: next.gold + reward.gold,
    reward,
    combatLog: log(state, ...messages, `戰鬥勝利！擊敗了 ${enemy.name}`)
  };
};

const playCard = (state, card) => {
  if (!inCombat(state) || !state.isPlayerTurn || !card) return state;
  if (!state.hand.some((c) => c.instanceId === card.instanceId)) return state;
  if (state.energy < card.energy) return state;

  const { player, enemy, messages } = applyCard(state.player, state.currentEnemy, card);
  const copy = card.effect === 'copy' ? [{ ...card, instanceId: uuidv4() }] : [];
  const played = card.type === 'power' ? [] : [card];
  const next = {
    ...state,
    player,
    currentEnemy: enemy,
    hand: state.hand.filter((c) => c.instanceId !== card.instanceId),
    energy: state.energy - card.energy,
    discardPile: [...state.discardPile, ...played, ...copy]
  };

  return withVictoryCheck(state, next, messages);
};

const endTurn = (state) => {
  if (!inCombat(state) || !state.isPlayerTurn) return state;
  const { player, enemy, messages } = triggerPassives({
    player: state.player,
    enemy: state.currentEnemy,
    messages: ['玩家結束回合']
  });
  const next = {
    ...state,
    player,
    currentEnemy: enemy,
    isPlayerTurn: false,
    hand: [],
    discardPile: [...state.discardPile, ...state.hand]
  };
  return withVictoryCheck(state, next, messages);
};

const resolveEnemyIntent = (player, enemy) => {
  const { intent } = enemy;
  switch (intent?.type) {
    case 'attack': {
      const damage = enemyAttackDamage(enemy, player);
      const absorbed = Math.min(player.block, damage);
      const message = absorbed > 0
        ? `敵人攻擊造成 ${damage} 點傷害，${absorbed} 點被格擋，玩家受到 ${damage - absorbed} 點傷害`
        : `敵人攻擊造成 ${damage} 點傷害`;
      return { player: absorbDamage(player, damage), enemy, message };
    }
    case 'defend':
      return { player, enemy: { ...enemy, block: enemy.block + intent.value }, message: `敵人獲得 ${intent.value} 點格擋` };
    case 'buff':
      return {
        player,
        enemy: { ...enemy, strength: (enemy.strength ?? 0) + ENEMY_BUFF_STRENGTH },
        message: `敵人獲得 ${ENEMY_BUFF_STRENGTH} 點力量`
      };
    default:
      return { player, enemy, message: '敵人什麼都沒做' };
  }
};

const enemyAction = (state) => {
  if (!inCombat(state) || state.isPlayerTurn) return state;
  const poisoned = triggerPoison({ ...state.currentEnemy, block: 0 });
  if (poisoned.enemy.currentHealth <= 0) {
    return withVictoryCheck(state, { ...state, currentEnemy: poisoned.enemy }, poisoned.messages);
  }
  const { player, enemy, message } = resolveEnemyIntent(state.player, poisoned.enemy);
  const next = {
    ...state,
    player,
    currentEnemy: tickDebuffs(enemy),
    combatLog: log(state, ...poisoned.messages, message)
  };
  return player.currentHealth <= 0 ? { ...next, gameState: GAME_STATE.GAME_OVER } : next;
};

const startPlayerTurn = (state) => {
  if (!inCombat(state) || state.isPlayerTurn) return state;
  return drawCards({
    ...state,
    player: { ...state.player, block: 0, drawNextTurn: 0 },
    currentEnemy: rollIntent(state.currentEnemy),
    energy: state.maxEnergy,
    turn: state.turn + 1,
    isPlayerTurn: true
  }, HAND_SIZE + (state.player.drawNextTurn ?? 0));
};

const chooseRewardCard = (state, cardId) => {
  const { reward } = state;
  if (state.gameState !== GAME_STATE.VICTORY || !reward || reward.pickedCardId) return state;
  if (!reward.cardChoices.includes(cardId)) return state;
  return {
    ...state,
    deck: [...state.deck, createCardInstance(cardId)],
    reward: { ...reward, pickedCardId: cardId }
  };
};

const continueAdventure = (state) => {
  if (state.gameState !== GAME_STATE.VICTORY) return state;
  return startCombat(state, state.floor + 1);
};

export const gameReducer = (state, action) => {
  switch (action.type) {
    case ACTION_TYPES.INIT_GAME:
      return initialState;
    case ACTION_TYPES.SELECT_CHARACTER:
      return selectCharacter(state, action.payload);
    case ACTION_TYPES.START_GAME:
      return startGame(state);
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
    default:
      return state;
  }
};
