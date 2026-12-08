import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COMBAT_LOG_LIMIT, EMPTY_STATS, RunError, applyAction, newRun, recordTransition, runView } from '../src/run.js';
import { nextCombatAction } from './autoplay.js';


const started = (characterId = 'ironclad', seed = 42) => {
  let result = { run: newRun({ id: 'run-1', now: 0, seed }), stats: { ...EMPTY_STATS } };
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
    assert.equal(newRun({ id: 'run-1', now: 5 }).state.gameState, 'start');
    const { run, stats } = started();
    assert.equal(run.state.gameState, 'combat');
    assert.equal(run.state.hand.length, 5);
    assert.deepEqual(stats, { runs: 1, deaths: 0, combatsWon: 0, bestFloor: 1, runsWon: 0 });
  });

  it('沒選角不能開打，未知角色不能選', () => {
    const run = newRun({ id: 'run-1', now: 0 });
    rejected(() => applyAction(run, EMPTY_STATS, { type: 'START_GAME' }), 400, '這個動作現在不能做');
    rejected(() => applyAction(run, EMPTY_STATS, { type: 'SELECT_CHARACTER', payload: 'hacker' }), 400, '這個動作現在不能做');
  });

  it('出牌只認手牌的 instanceId，卡片內容以服務端為準', () => {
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
    const won = fightUntilDone(started());
    assert.equal(won.run.state.gameState, 'victory');
    assert.deepEqual(won.stats, { runs: 1, deaths: 0, combatsWon: 1, bestFloor: 1, runsWon: 0 });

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
    const { run, stats } = started();
    const state = {
      ...run.state,
      player: { ...run.state.player, currentHealth: 1, block: 0 },
      currentEnemy: { ...run.state.currentEnemy, intent: { id: 'test_hit', damage: 10 } },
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

describe('種子與營火', () => {
  it('同一個種子、同一串動作得到同一局', () => {
    const play = () => applyAction(started('silent', 7).run, EMPTY_STATS, { type: 'END_TURN' }).run.state;
    assert.deepEqual(play(), play());
    assert.notDeepEqual(started('silent', 7).run.state.hand.map((c) => c.id), started('silent', 8).run.state.hand.map((c) => c.id).concat('x'));
  });

  it('營火只能在營火畫面休息；休息回復最大生命 30% 並進下一層', () => {
    const { run, stats } = started();
    rejected(() => applyAction(run, stats, { type: 'REST' }), 400, '這個動作現在不能做');
    const atRest = { ...run, state: { ...run.state, gameState: 'rest', floor: 7, player: { ...run.state.player, currentHealth: 30 } } };
    const rested = applyAction(atRest, stats, { type: 'REST' });
    assert.equal(rested.run.state.player.currentHealth, 30 + Math.floor(run.state.player.maxHealth * 0.3));
    assert.equal(rested.run.state.floor, 8);
    assert.equal(rested.run.state.gameState, 'combat');
  });
});

describe('recordTransition', () => {
  it('打倒首領同時記勝場與通關', () => {
    const after = recordTransition(EMPTY_STATS, { gameState: 'combat', floor: 11 }, { gameState: 'cleared', floor: 11 });
    assert.deepEqual(after, { ...EMPTY_STATS, combatsWon: 1, runsWon: 1, bestFloor: 11 });
  });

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
    assert.deepEqual(view.piles, { deck: 10, draw: run.state.drawPile.length, discard: 0, exhaust: 0 });
    assert.equal(view.seed, undefined);
    assert.equal(view.rng, undefined);
    assert.equal(view.id, 'run-1');
    assert.equal(runView(null), null);
  });
});
