/**
 * 大廳帳號的一局殺戮尖塔：直接套用前端同一份 gameReducer，服務端只決定玩家能送哪些動作。
 * 敵人行動與下一回合開始由服務端接在「結束回合」後面執行，前端不能自己觸發。
 */
import { ACTION_TYPES, GAME_STATE, gameReducer, initialState, pileCounts } from '../../src/game/reducer.js';
import { randomSeed } from '../../src/game/rng.js';

export const COMBAT_LOG_LIMIT = 50;
export const EMPTY_STATS = Object.freeze({ runs: 0, deaths: 0, combatsWon: 0, bestFloor: 0, runsWon: 0 });

export class RunError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'RunError';
    this.status = status;
  }
}

const isId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 64;

/** seed 決定這局的抽牌、敵人與獎勵；只存在服務端，不回給前端。 */
export const newRun = ({ id, now, seed = randomSeed() }) => ({ id, startedAt: now, seed, state: initialState });

const inCombat = (state) => state.gameState === GAME_STATE.COMBAT;

function endTurn(state) {
  let next = gameReducer(state, { type: ACTION_TYPES.END_TURN });
  if (next === state) return state;
  if (inCombat(next) && !next.isPlayerTurn) next = gameReducer(next, { type: ACTION_TYPES.ENEMY_ACTION });
  if (inCombat(next) && !next.isPlayerTurn) next = gameReducer(next, { type: ACTION_TYPES.START_PLAYER_TURN });
  return next;
}

/** 依玩家送來的 { type, payload } 算出下一個狀態；動作在目前狀態不成立時回傳原狀態。 */
function reduce(run, { type, payload }) {
  const { state } = run;
  switch (type) {
    case ACTION_TYPES.SELECT_CHARACTER:
      if (state.gameState !== GAME_STATE.START || !isId(payload)) return state;
      return gameReducer(state, { type, payload });
    case ACTION_TYPES.START_GAME:
      if (state.gameState !== GAME_STATE.START) return state;
      return gameReducer(state, { type, payload: { seed: run.seed } });
    case ACTION_TYPES.PLAY_CARD: {
      // 只接受手牌裡的卡，卡片內容以服務端的手牌為準
      const card = isId(payload) ? state.hand.find((c) => c.instanceId === payload) : undefined;
      return card ? gameReducer(state, { type, payload: card }) : state;
    }
    case ACTION_TYPES.END_TURN:
      return endTurn(state);
    case ACTION_TYPES.CHOOSE_REWARD_CARD:
      return isId(payload) ? gameReducer(state, { type, payload }) : state;
    case ACTION_TYPES.CONTINUE_ADVENTURE:
    case ACTION_TYPES.REST:
      return gameReducer(state, { type });
    default:
      throw new RunError(400, '不支援的動作');
  }
}

const trimLog = (state) =>
  state.combatLog.length > COMBAT_LOG_LIMIT ? { ...state, combatLog: state.combatLog.slice(0, COMBAT_LOG_LIMIT) } : state;

/** 一局開始、勝場、陣亡與最高樓層，依狀態轉換記入戰績。 */
export function recordTransition(stats, before, after) {
  let next = stats;
  if (before.gameState === GAME_STATE.START && inCombat(after)) next = { ...next, runs: next.runs + 1 };
  if (inCombat(before) && (after.gameState === GAME_STATE.VICTORY || after.gameState === GAME_STATE.CLEARED)) {
    next = { ...next, combatsWon: next.combatsWon + 1 };
  }
  if (before.gameState !== GAME_STATE.CLEARED && after.gameState === GAME_STATE.CLEARED) {
    next = { ...next, runsWon: (next.runsWon ?? 0) + 1 };
  }
  if (before.gameState !== GAME_STATE.GAME_OVER && after.gameState === GAME_STATE.GAME_OVER) {
    next = { ...next, deaths: next.deaths + 1 };
  }
  if (after.floor > next.bestFloor) next = { ...next, bestFloor: after.floor };
  return next;
}

/** 回傳 { run, stats }；動作不成立時丟 RunError(400)。 */
export function applyAction(run, stats, action) {
  if (action === null || typeof action !== 'object' || typeof action.type !== 'string') {
    throw new RunError(400, '不支援的動作');
  }
  const next = reduce(run, action);
  if (next === run.state) throw new RunError(400, '這個動作現在不能做');
  return { run: { ...run, state: trimLog(next) }, stats: recordTransition(stats, run.state, next) };
}

/**
 * 回給前端的局面。牌堆只給張數，不給順序；亂數種子與狀態不外送，避免推算下一張牌與敵人意圖。
 */
export function runView(run) {
  if (!run) return null;
  const { deck, drawPile, discardPile, exhaustPile = [], seed, rng, ...visible } = run.state;
  return {
    id: run.id,
    startedAt: run.startedAt,
    ...visible,
    piles: pileCounts({ deck, drawPile, discardPile, exhaustPile }),
  };
}
