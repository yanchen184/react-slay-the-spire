import { charactersData } from '../data/characters';
import { cardsData } from '../data/cards';
import { firstCombatEnemies } from '../data/enemies';
import { v4 as uuidv4 } from 'uuid';
import { ENEMY_BUFF_STRENGTH, HAND_SIZE, absorbDamage, attackDamage, enemyAttackDamage, tickDebuffs } from './rules';
import { channelOrb, evokeOrbs, triggerPassives } from './orbs';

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
  START_PLAYER_TURN: 'START_PLAYER_TURN'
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
  combatLog: []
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
      orbSlots: character.orbSlots ?? 0,
      orbs: []
    },
    deck: character.startingDeck.map((cardId) => ({
      ...cardsData.find((card) => card.id === cardId),
      instanceId: uuidv4()
    }))
  };
};

const startGame = (state) => {
  if (!state.player) return state;
  const picked = firstCombatEnemies[Math.floor(Math.random() * firstCombatEnemies.length)];
  const drawPile = shuffle(state.deck);
  const enemy = rollIntent({ ...picked, block: 0, vulnerable: 0, weak: 0, strength: 0 });

  return drawCards({
    ...state,
    gameState: GAME_STATE.COMBAT,
    currentEnemy: enemy,
    drawPile,
    hand: [],
    discardPile: [],
    energy: state.maxEnergy,
    turn: 1,
    isPlayerTurn: true,
    combatLog: [{ message: `戰鬥開始！對戰 ${enemy.name}`, timestamp: Date.now() }]
  }, HAND_SIZE);
};

const addDebuff = (enemy, card, key, label, messages) => {
  if (card.effect !== key) return enemy;
  messages.push(`${enemy.name} 獲得 ${card.effectValue} 層${label}`);
  return { ...enemy, [key]: (enemy[key] ?? 0) + card.effectValue };
};

const applyCard = (state, card) => {
  let { player, currentEnemy: enemy } = state;
  const messages = [`玩家使用了 ${card.name}`];

  if (card.type === 'attack') {
    enemy = absorbDamage(enemy, attackDamage(card.value, player, enemy));
    enemy = addDebuff(enemy, card, 'vulnerable', '易傷', messages);
    enemy = addDebuff(enemy, card, 'weak', '虛弱', messages);
  } else if (card.effect === 'block') {
    player = { ...player, block: player.block + card.value };
  }

  const combat = { player, enemy, messages };
  if (card.effect === 'channel') return channelOrb(combat, card.effectValue);
  if (card.effect === 'evoke') return evokeOrbs(combat, card.effectValue);
  return combat;
};

const withVictoryCheck = (state, next, messages) => {
  const enemy = next.currentEnemy;
  if (enemy.currentHealth > 0) return { ...next, combatLog: log(state, ...messages) };
  return {
    ...next,
    gameState: GAME_STATE.VICTORY,
    combatLog: log(state, ...messages, `戰鬥勝利！擊敗了 ${enemy.name}`)
  };
};

const playCard = (state, card) => {
  if (!inCombat(state) || !state.isPlayerTurn || !card) return state;
  if (!state.hand.some((c) => c.instanceId === card.instanceId)) return state;
  if (state.energy < card.energy) return state;

  const { player, enemy, messages } = applyCard(state, card);
  const next = {
    ...state,
    player,
    currentEnemy: enemy,
    hand: state.hand.filter((c) => c.instanceId !== card.instanceId),
    energy: state.energy - card.energy,
    discardPile: [...state.discardPile, card]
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
  const { player, enemy, message } = resolveEnemyIntent(state.player, { ...state.currentEnemy, block: 0 });
  const next = {
    ...state,
    player,
    currentEnemy: tickDebuffs(enemy),
    combatLog: log(state, message)
  };
  return player.currentHealth <= 0 ? { ...next, gameState: GAME_STATE.GAME_OVER } : next;
};

const startPlayerTurn = (state) => {
  if (!inCombat(state) || state.isPlayerTurn) return state;
  return drawCards({
    ...state,
    player: { ...state.player, block: 0 },
    currentEnemy: rollIntent(state.currentEnemy),
    energy: state.maxEnergy,
    turn: state.turn + 1,
    isPlayerTurn: true
  }, HAND_SIZE);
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
    default:
      return state;
  }
};
