/** 測試用：可重現的亂數與簡單打法（先出攻擊牌，沒有可出的牌就結束回合）。 */
import { mock } from 'node:test';

export function seedRandom(seed = 1) {
  let value = seed >>> 0;
  return mock.method(Math, 'random', () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 2 ** 32;
  });
}

/** state 是 runView 或 run.state；回傳下一個 { type, payload }，或戰鬥外時回傳 null。 */
export function nextCombatAction(state) {
  if (state.gameState !== 'combat' || !state.isPlayerTurn) return null;
  const playable = state.hand.filter((card) => card.energy <= state.energy);
  const card = playable.find((c) => c.type === 'attack') ?? playable[0];
  return card ? { type: 'PLAY_CARD', payload: card.instanceId } : { type: 'END_TURN' };
}
