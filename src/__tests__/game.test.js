import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { GameContext, GameProvider, useGameContext } from '../contexts/GameContext';
import { ACTION_TYPES, GAME_STATE, gameReducer, initialState, pileCounts } from '../game/reducer';

const CHARACTER_ID = { 鐵甲戰士: 'ironclad', 沉默獵手: 'silent', 故障機器人: 'defect' };

/** 用 reducer 模擬開局，找出第一個符合條件的種子，讓 UI 測試能指定敵人與起手牌。 */
const opening = (characterId, seed) => [
  { type: ACTION_TYPES.SELECT_CHARACTER, payload: characterId },
  { type: ACTION_TYPES.START_GAME, payload: { seed } }
].reduce(gameReducer, initialState);

const findSeed = (character, predicate) => {
  for (let seed = 1; seed < 20000; seed += 1) {
    if (predicate(opening(CHARACTER_ID[character], seed))) return seed;
  }
  throw new Error(`找不到符合條件的種子：${character}`);
};

const count = (state, id) => state.hand.filter((c) => c.id === id).length;
const vs = (enemyId, moveId) => (s) => s.currentEnemy.id === enemyId && (!moveId || s.currentEnemy.intent.id === moveId);

const wait = (ms) => act(() => { jest.advanceTimersByTime(ms); });
const cards = () => [...document.querySelectorAll('.hand-container .card')];
const cardNames = () => cards().map((c) => c.querySelector('.card-name').textContent);
const health = (who) => Number(document.querySelector(`.health-bar.${who} .health-text`).textContent.split(' / ')[0]);
const status = (who, key) => Number(document.querySelector(`.${who}-stats .status-effect.${key} .effect-value`)?.textContent ?? 0);
const energy = () => document.querySelector('.energy-text').textContent;
const turn = () => document.querySelector('.turn-value').textContent;
const intentText = () => document.querySelector('.enemy-intent .intent-text')?.textContent;
const pile = (kind) => document.querySelector(`.pile.${kind}`)?.textContent;
const click = (text) => fireEvent.click(screen.getByText(text));

const play = (name, gap = 100) => {
  const card = cards().find((c) => c.querySelector('.card-name').textContent === name);
  wait(1000);
  fireEvent.click(card);
  wait(gap);
  fireEvent.click(card);
};

const endTurn = () => {
  click('結束回合');
  wait(1500);
};

let ctx;
const Probe = () => { ctx = useGameContext(); return null; };

/** 以指定種子開局；回傳該種子，方便同一局再用 reducer 對照。 */
const start = (character, predicate = () => true) => {
  const seed = findSeed(character, predicate);
  render(<GameProvider createSeed={() => seed}><Probe /><App /></GameProvider>);
  click(character);
  click('開始冒險');
  return seed;
};

beforeEach(() => {
  jest.useFakeTimers('modern');
  ctx = undefined;
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('戰鬥', () => {
  test.each([
    ['鐵甲戰士', 80, 5, '燃燒之血'],
    ['沉默獵手', 70, 7, '蛇之戒指'],
    ['故障機器人', 75, 5, '破裂核心']
  ])('COMBAT-1 %s 以 %i 血、3 能量、%i 張手牌開局，並顯示遺物', (name, hp, handSize, relic) => {
    start(name);
    expect(health('player')).toBe(hp);
    expect(energy()).toBe('3 / 3 能量');
    expect(cards()).toHaveLength(handSize);
    expect(document.querySelector('.player-relic .relic-name').textContent).toContain(relic);
    expect(pile('draw')).toContain(String(ctx.deck.length - handSize));
    expect(pile('discard')).toContain('0');
  });

  test('COMBAT-2 打擊扣 1 能量、造成 6 點傷害、離開手牌並進棄牌堆', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm')(s) && count(s, 'strike') >= 1);
    const hp = health('enemy');
    play('打擊');
    expect(health('enemy')).toBe(hp - 6);
    expect(energy()).toBe('2 / 3 能量');
    expect(cards()).toHaveLength(4);
    expect(pile('discard')).toContain('1');
  });

  test('COMBAT-3 能量不足時不能出牌', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm')(s) && count(s, 'strike') >= 4);
    const hp = health('enemy');
    play('打擊'); play('打擊'); play('打擊'); play('打擊');
    expect(health('enemy')).toBe(hp - 18);
    expect(cards()).toHaveLength(2);
    expect(energy()).toBe('0 / 3 能量');
  });

  test('COMBAT-4 意圖顯示招式名與傷害；格擋先吸收敵人攻擊，下回合開始清除', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm', 'chomp')(s) && count(s, 'defend') >= 1);
    expect(document.querySelector('.enemy-intent .intent-name').textContent).toBe('啃咬');
    expect(intentText()).toBe('⚔️ 11');
    play('防禦');
    expect(status('player', 'block')).toBe(5);
    endTurn();
    expect(health('player')).toBe(80 - 6);
    expect(status('player', 'block')).toBe(0);
  });

  test('COMBAT-5 非攻擊意圖顯示類型：邪教徒第一回合唸咒（強化）', () => {
    start('鐵甲戰士', vs('cultist'));
    expect(document.querySelector('.enemy-intent').classList).toContain('buff');
    expect(intentText()).toBe('💪 強化');
  });

  test('COMBAT-6 結束回合後敵人行動，玩家補滿能量並抽 5 張', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm')(s) && count(s, 'strike') >= 1);
    play('打擊');
    click('結束回合');
    expect(turn()).toBe('敵人');
    expect(screen.getByText('結束回合')).toBeDisabled();
    expect(screen.getByText('沒有手牌')).toBeInTheDocument();
    wait(1500);
    expect(turn()).toBe('玩家');
    expect(energy()).toBe('3 / 3 能量');
    expect(cards()).toHaveLength(5);
    expect(ctx.turn).toBe(2);
  });

  test('COMBAT-7 抽牌堆用完後重用棄牌堆', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    endTurn();
    endTurn();
    expect(cards()).toHaveLength(5);
    expect(Number(pile('draw').match(/\d+/)[0]) + Number(pile('discard').match(/\d+/)[0])).toBe(5);
  });

  test('COMBAT-8 重擊造成 8 點傷害並給予 2 層易傷，易傷期間攻擊 ×1.5、敵人回合結束時遞減', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm')(s) && count(s, 'bash') === 1 && count(s, 'strike') >= 1);
    const hp = health('enemy');
    play('重擊');
    expect(health('enemy')).toBe(hp - 8);
    expect(status('enemy', 'vulnerable')).toBe(2);
    play('打擊');
    expect(health('enemy')).toBe(hp - 8 - 9);
    endTurn();
    expect(status('enemy', 'vulnerable')).toBe(1);
  });

  test('COMBAT-9 制敵給予 1 層虛弱，敵人攻擊 ×0.75 且意圖顯示調整後數值', () => {
    start('沉默獵手', (s) => vs('jaw_worm', 'chomp')(s) && count(s, 'neutralize') === 1);
    expect(intentText()).toBe('⚔️ 11');
    play('制敵');
    expect(status('enemy', 'weak')).toBe(1);
    expect(intentText()).toBe('⚔️ 8');
    endTurn();
    expect(health('player')).toBe(70 - 8);
  });

  test('COMBAT-12 破裂核心開局充能 1 顆閃電球；電擊再充能，二重施法釋放最早那顆 2 次各 7 點', () => {
    start('故障機器人', (s) => vs('jaw_worm')(s) && count(s, 'zap') >= 1 && count(s, 'dualcast') === 1);
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(1);
    play('電擊');
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(2);
    const hp = health('enemy');
    play('二重施法');
    expect(energy()).toBe('1 / 3 能量');
    expect(health('enemy')).toBe(hp - 14);
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(1);
  });

  test('COMBAT-13 閃電球在玩家回合結束時造成 2 點傷害且留在槽位', () => {
    start('故障機器人', vs('jaw_worm'));
    const hp = health('enemy');
    click('結束回合');
    expect(health('enemy')).toBe(hp - 2);
    wait(1500);
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(1);
  });

  test('COMBAT-14 玩家狀態以徽章顯示：敵人施加的虛弱出現在玩家面板', () => {
    start('鐵甲戰士', vs('acid_slime', 'lick'));
    endTurn();
    expect(status('player', 'weak')).toBe(1);
  });
});

describe('流程', () => {
  const win = () => {
    for (let i = 0; i < 30 && !screen.queryByText('勝利！'); i += 1) {
      while (cards().some((c) => c.matches('.attack:not(.disabled)'))) {
        play(cards().find((c) => c.matches('.attack:not(.disabled)')).querySelector('.card-name').textContent);
      }
      if (!screen.queryByText('勝利！')) endTurn();
    }
  };

  const lose = () => {
    for (let i = 0; i < 60 && !screen.queryByText('遊戲結束'); i += 1) {
      click('結束回合');
      wait(1000);
      if (!screen.queryByText('遊戲結束')) wait(500);
    }
  };

  test('FLOW-1 未選角色不能開始', () => {
    render(<GameProvider><App /></GameProvider>);
    expect(screen.getByText('開始冒險')).toBeDisabled();
  });

  test('FLOW-2 可以打到勝利', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    win();
    expect(screen.getByText('你擊敗了 顎蟲！')).toBeInTheDocument();
  });

  test('FLOW-3 血量歸零時失敗，可以重新開始', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    lose();
    expect(screen.getByText('你被 顎蟲 擊敗了！')).toBeInTheDocument();
    click('重新開始');
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    expect(screen.getByText('開始冒險')).toBeDisabled();
  });

  test('FLOW-4 雙擊間隔小於 300ms 才出牌', () => {
    start('鐵甲戰士', (s) => vs('jaw_worm')(s) && count(s, 'strike') >= 3);
    const hp = health('enemy');
    play('打擊', 300);
    expect(health('enemy')).toBe(hp);
    play('打擊', 299);
    expect(health('enemy')).toBe(hp - 6);
    play('打擊', 0);
    expect(health('enemy')).toBe(hp - 12);
  });

  test('FLOW-5 敵人行動後到玩家回合開始前，結束回合按鈕維持停用，下一輪剛好 5 張手牌', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    click('結束回合');
    wait(1000);
    expect(turn()).toBe('敵人');
    expect(screen.getByText('結束回合')).toBeDisabled();
    click('結束回合');
    wait(500);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
    wait(1500);
    expect(cards()).toHaveLength(5);
  });

  test('FLOW-5 同一次事件內連呼叫兩次結束回合，敵人只行動一次', () => {
    start('鐵甲戰士', vs('jaw_worm', 'chomp'));
    const { endTurn: end } = ctx;
    act(() => { end(); end(); });
    wait(1500);
    expect(health('player')).toBe(80 - 11);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
  });

  test('FLOW-6 失敗後立刻重新開始不會白屏，再開新局一切正常', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    start('鐵甲戰士', vs('jaw_worm'));
    lose();
    click('重新開始');
    wait(2000);
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    click('沉默獵手');
    click('開始冒險');
    wait(2000);
    expect(health('player')).toBe(70);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(7);
    const crashes = errors.mock.calls.filter(([m]) => !String(m).includes('ReactDOMTestUtils.act'));
    expect(crashes).toEqual([]);
  });

  test('FLOW-8 第一層只會遇到普通敵人', () => {
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((seed) => {
      expect(opening('ironclad', seed).currentEnemy.difficulty).toBe('easy');
    });
    start('鐵甲戰士');
    expect(screen.queryByText('BOSS')).not.toBeInTheDocument();
    expect(screen.queryByText('精英')).not.toBeInTheDocument();
  });

  test('FLOW-9 勝利發放金幣並可從本角色卡牌選 1 張加入牌組', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    win();
    const { gold, reward } = ctx;
    expect(screen.getByText(`+${reward.gold} 金幣`)).toBeInTheDocument();
    expect(screen.getByText(`目前金幣：${gold}`)).toBeInTheDocument();
    const choices = screen.getAllByRole('button').filter((b) => b.classList.contains('reward-card'));
    expect(choices).toHaveLength(3);

    const name = choices[0].querySelector('.reward-card-name').textContent;
    fireEvent.click(choices[0]);
    expect(screen.getByText(`已加入牌組：${name}`)).toBeInTheDocument();
    choices.forEach((b) => expect(b).toBeDisabled());
    expect(ctx.deck).toHaveLength(11);
  });

  test('FLOW-10 繼續冒險進入第 2 層，保留生命值、金幣與牌組', () => {
    start('鐵甲戰士', vs('jaw_worm'));
    win();
    const { gold } = ctx;
    const hp = ctx.player.currentHealth;
    click('繼續冒險');
    expect(screen.getByText('第 2 / 11 層')).toBeInTheDocument();
    expect(screen.getByText(`💰 ${gold}`)).toBeInTheDocument();
    expect(health('player')).toBe(hp);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
  });

  test('FLOW-11 不選卡直接繼續冒險等於略過，牌組不變', () => {
    start('沉默獵手', vs('jaw_worm'));
    win();
    const deckSize = ctx.deck.length;
    click('繼續冒險');
    expect(screen.getByText('第 2 / 11 層')).toBeInTheDocument();
    expect(ctx.deck).toHaveLength(deckSize);
  });
});

describe('營火與通關畫面', () => {
  const renderWith = (state, actions) => {
    const value = { ...state, piles: pileCounts(state), ...actions, ACTION_TYPES, GAME_STATE };
    render(<GameContext.Provider value={value}><App /></GameContext.Provider>);
  };

  const base = () => opening('ironclad', 1);

  test('FLOW-12 營火顯示樓層與可回復量（最大生命 30%，不超過上限），按下呼叫休息', () => {
    const rest = jest.fn();
    const s = base();
    renderWith({ ...s, gameState: GAME_STATE.REST, floor: 7, currentEnemy: null, player: { ...s.player, currentHealth: 40 } }, { rest });
    expect(screen.getByText(/第 7 \/ 11 層/)).toBeInTheDocument();
    click('休息：回復 24 點生命');
    expect(rest).toHaveBeenCalledTimes(1);
  });

  test('FLOW-12 生命接近上限時只回復到上限', () => {
    const s = base();
    renderWith({ ...s, gameState: GAME_STATE.REST, floor: 10, currentEnemy: null, player: { ...s.player, currentHealth: 75 } }, { rest: jest.fn() });
    expect(screen.getByText('休息：回復 5 點生命')).toBeInTheDocument();
  });

  test('FLOW-13 擊敗首領顯示通關畫面，可以再玩一次', () => {
    const restartGame = jest.fn();
    const s = base();
    renderWith({
      ...s,
      gameState: GAME_STATE.CLEARED,
      floor: 11,
      gold: 300,
      reward: { gold: 80, cardChoices: [] },
      currentEnemy: { ...s.currentEnemy, name: '守護者', currentHealth: 0 }
    }, { restartGame });
    expect(screen.getByText('通關！')).toBeInTheDocument();
    expect(screen.getByText(/你擊敗了 守護者/)).toBeInTheDocument();
    click('再玩一次');
    expect(restartGame).toHaveBeenCalledTimes(1);
  });
});
