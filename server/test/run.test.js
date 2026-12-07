import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { COMBAT_LOG_LIMIT, EMPTY_STATS, RunError, applyAction, newRun, recordTransition, runView } from '../src/run.js';
import { nextCombatAction, seedRandom } from './autoplay.js';

let random;
afterEach(() => random?.mock.restore());

const started = (characterId = 'ironclad') => {
  let result = { run: newRun({ id: 'run-1', now: 0 }), stats: { ...EMPTY_STATS } };
  result = applyAction(result.run, result.stats, { type: 'SELECT_CHARACTER', payload: characterId });
  return applyAction(result.run, result.stats, { type: 'START_GAME' });
};

const rejected = (fn, status, message) => assert.throws(fn, (error) => error instanceof RunError && error.status === status && error.message === message);

function fightUntilDone(result, limit = 300) {
  let current = result;
  for (let i = 0; i < limit; i += 1) {
    const action = nextCombatAction(current.run.state);
    if (!action) return current;
    current = applyAction(current.run, current.stats, action);
  }
  throw new Error('戰鬥沒有在限制內結束');
}

describe('一局的流程', () => {
  it('新局在選角畫面，選角開打後記一局、最高第 1 層', () => {
    random = seedRandom(7);
    assert.equal(newRun({ id: 'run-1', now: 5 }).state.gameState, 'start');
    const { run, stats } = started();
    assert.equal(run.state.gameState, 'combat');
    assert.equal(run.state.hand.length, 5);
    assert.deepEqual(stats, { runs: 1, deaths: 0, combatsWon: 0, bestFloor: 1 });
  });

  it('沒選角不能開打，未知角色不能選', () => {
    const run = newRun({ id: 'run-1', now: 0 });
    rejected(() => applyAction(run, EMPTY_STATS, { type: 'START_GAME' }), 400, '這個動作現在不能做');
    rejected(() => applyAction(run, EMPTY_STATS, { type: 'SELECT_CHARACTER', payload: 'hacker' }), 400, '這個動作現在不能做');
  });

  it('出牌只認手牌的 instanceId，卡片內容以服務端為準', () => {
    random = seedRandom(3);
    const { run, stats } = started();
    const forged = { ...run.state.hand[0], damage: 999, energy: 0 };
    rejected(() => applyAction(run, stats, { type: 'PLAY_CARD', payload: forged }), 400, '這個動作現在不能做');
    rejected(() => applyAction(run, stats, { type: 'PLAY_CARD', payload: 'not-in-hand' }), 400, '這個動作現在不能做');

    const card = run.state.hand.find((c) => c.energy <= run.state.energy);
    const after = applyAction(run, stats, { type: 'PLAY_CARD', payload: card.instanceId });
    assert.equal(after.run.state.energy, run.state.energy - card.energy);
    assert.ok(!after.run.state.hand.some((c) => c.instanceId === card.instanceId));
  });

  it('結束回合後由服務端跑完敵人行動並開始下一回合', () => {
    random = seedRandom(11);
    const { run, stats } = started();
    const after = applyAction(run, stats, { type: 'END_TURN' });
    assert.equal(after.run.state.turn, 2);
    assert.equal(after.run.state.isPlayerTurn, true);
    assert.equal(after.run.state.energy, after.run.state.maxEnergy);
  });

  it('前端不能直接送敵人行動、開新回合或重開', () => {
    const { run, stats } = started();
    for (const type of ['ENEMY_ACTION', 'START_PLAYER_TURN', 'INIT_GAME', 'unknown']) {
      rejected(() => applyAction(run, stats, { type }), 400, '不支援的動作');
    }
    rejected(() => applyAction(run, stats, null), 400, '不支援的動作');
  });

  it('打贏後記勝場，選獎勵卡、繼續冒險到第 2 層', () => {
    random = seedRandom(42);
    const won = fightUntilDone(started());
    assert.equal(won.run.state.gameState, 'victory');
    assert.deepEqual(won.stats, { runs: 1, deaths: 0, combatsWon: 1, bestFloor: 1 });

    const [choice] = won.run.state.reward.cardChoices;
    rejected(() => applyAction(won.run, won.stats, { type: 'CHOOSE_REWARD_CARD', payload: 'not-offered' }), 400, '這個動作現在不能做');
    const picked = applyAction(won.run, won.stats, { type: 'CHOOSE_REWARD_CARD', payload: choice });
    assert.equal(picked.run.state.deck.length, won.run.state.deck.length + 1);
    rejected(() => applyAction(picked.run, picked.stats, { type: 'CHOOSE_REWARD_CARD', payload: choice }), 400, '這個動作現在不能做');

    const next = applyAction(picked.run, picked.stats, { type: 'CONTINUE_ADVENTURE' });
    assert.equal(next.run.state.gameState, 'combat');
    assert.equal(next.run.state.floor, 2);
    assert.equal(next.stats.bestFloor, 2);
  });

  it('生命歸零時記一次陣亡，之後不能再出牌', () => {
    random = seedRandom(5);
    const { run, stats } = started();
    const state = {
      ...run.state,
      player: { ...run.state.player, currentHealth: 1, block: 0 },
      currentEnemy: { ...run.state.currentEnemy, intent: { type: 'attack', value: 10 } },
    };
    const dead = applyAction({ ...run, state }, stats, { type: 'END_TURN' });
    assert.equal(dead.run.state.gameState, 'game_over');
    assert.equal(dead.stats.deaths, 1);
    rejected(() => applyAction(dead.run, dead.stats, { type: 'END_TURN' }), 400, '這個動作現在不能做');
  });

  it(`戰鬥紀錄只保留最新 ${COMBAT_LOG_LIMIT} 筆`, () => {
    const { run, stats } = started();
    const combatLog = Array.from({ length: COMBAT_LOG_LIMIT + 20 }, (_, i) => ({ message: `m${i}`, timestamp: i }));
    const after = applyAction({ ...run, state: { ...run.state, combatLog } }, stats, { type: 'END_TURN' });
    assert.equal(after.run.state.combatLog.length, COMBAT_LOG_LIMIT);
  });
});

describe('recordTransition', () => {
  it('只在狀態轉換那一下記錄', () => {
    const combat = { gameState: 'combat', floor: 3 };
    assert.deepEqual(recordTransition(EMPTY_STATS, combat, combat), { ...EMPTY_STATS, bestFloor: 3 });
    assert.deepEqual(recordTransition(EMPTY_STATS, { gameState: 'victory', floor: 3 }, { gameState: 'victory', floor: 3 }).combatsWon, 0);
  });
});

describe('runView', () => {
  it('牌堆只給張數，不透露抽牌順序', () => {
    const { run } = started();
    const view = runView(run);
    assert.equal(view.drawPile, undefined);
    assert.equal(view.deck, undefined);
    assert.deepEqual(view.piles, { deck: 10, draw: run.state.drawPile.length, discard: 0 });
    assert.equal(view.id, 'run-1');
    assert.equal(runView(null), null);
  });
});
