import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { GameProvider, useGameContext } from '../contexts/GameContext';
import { firstCombatEnemies } from '../data/enemies';

const ATTACK = 0;
const DEFEND = 0.5;
const BUFF = 0.9;

let queue;
let roll;

const wait = (ms) => act(() => { jest.advanceTimersByTime(ms); });
const cards = () => [...document.querySelectorAll('.card')];
const cardNames = () => cards().map((c) => c.querySelector('.card-name').textContent);
const health = (who) => Number(document.querySelector(`.health-bar.${who} .health-text`).textContent.split(' / ')[0]);
const block = (who) => Number(document.querySelector(`.${who}-stats .status-effect.block .effect-value`)?.textContent ?? 0);
const enemyPick = (enemyId) => (firstCombatEnemies.findIndex((e) => e.id === enemyId) + 0.5) / firstCombatEnemies.length;
const debuff = (who, key) => Number(document.querySelector(`.${who}-stats .status-effect.${key} .effect-value`)?.textContent ?? 0);
const energy = () => document.querySelector('.energy-text').textContent;
const turn = () => document.querySelector('.turn-value').textContent;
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

// intent 同時決定起手牌：ATTACK 時牌組倒序，DEFEND 與 BUFF 時照原順序。
const start = (character, enemyId, intent) => {
  render(<GameProvider><App /></GameProvider>);
  click(character);
  queue = [enemyPick(enemyId)];
  roll = intent;
  click('開始冒險');
};

beforeEach(() => {
  jest.useFakeTimers('modern');
  queue = [];
  roll = ATTACK;
  jest.spyOn(Math, 'random').mockImplementation(() => (queue.length ? queue.shift() : roll));
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('戰鬥', () => {
  test.each([
    ['鐵甲戰士', 80, ['重擊', '防禦', '防禦', '防禦', '防禦']],
    ['沉默獵手', 70, ['制敵', '防禦', '防禦', '防禦', '防禦']],
    ['故障機器人', 75, ['二重施法', '電擊', '防禦', '防禦', '防禦']],
  ])('COMBAT-1 %s 以 %i 血、3 能量、5 張手牌開局', (name, hp, hand) => {
    start(name, 'jaw_worm', ATTACK);
    expect(health('player')).toBe(hp);
    expect(energy()).toBe('3 / 3 能量');
    expect(cardNames()).toEqual(hand);
  });

  test('COMBAT-2 打擊扣 1 能量、造成 6 點傷害並離開手牌', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    play('打擊');
    expect(health('enemy')).toBe(36);
    expect(energy()).toBe('2 / 3 能量');
    expect(cards()).toHaveLength(4);
  });

  test('COMBAT-3 能量不足時不能出牌', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    play('打擊'); play('打擊'); play('打擊'); play('打擊');
    expect(health('enemy')).toBe(24);
    expect(cards()).toHaveLength(2);
  });

  test('COMBAT-4 格擋先吸收敵人攻擊', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    expect(screen.getByText('攻擊 8')).toBeInTheDocument();
    play('防禦');
    endTurn();
    expect(health('player')).toBe(77);
    expect(block('player')).toBe(0);
  });

  test('COMBAT-5 敵人的格擋先吸收玩家攻擊', () => {
    start('鐵甲戰士', 'jaw_worm', DEFEND);
    endTurn();
    expect(block('enemy')).toBe(7);
    play('重擊');
    expect(block('enemy')).toBe(0);
    expect(health('enemy')).toBe(41);
  });

  test('COMBAT-6 結束回合後敵人行動，玩家補滿能量並抽 5 張', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    play('打擊');
    click('結束回合');
    expect(turn()).toBe('敵人');
    expect(screen.getByText('結束回合')).toBeDisabled();
    expect(screen.getByText('沒有手牌')).toBeInTheDocument();
    wait(1500);
    expect(turn()).toBe('玩家');
    expect(energy()).toBe('3 / 3 能量');
    expect(cards()).toHaveLength(5);
  });

  test('COMBAT-7 抽牌堆用完後重用棄牌堆', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    endTurn();
    endTurn();
    expect(cards()).toHaveLength(5);
  });

  test('COMBAT-10 玩家的格擋在敵人攻擊後保留到敵人回合結束，下個玩家回合開始時清除', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    roll = BUFF;
    play('防禦'); play('防禦'); play('防禦');
    click('結束回合');
    wait(1000);
    expect(block('player')).toBe(7);
    expect(health('player')).toBe(80);
    wait(500);
    expect(block('player')).toBe(0);
  });

  test('COMBAT-11 敵人的格擋保留到玩家回合，敵人下次行動前清除', () => {
    start('鐵甲戰士', 'jaw_worm', DEFEND);
    endTurn();
    expect(block('enemy')).toBe(7);
    endTurn();
    expect(block('enemy')).toBe(7);
  });

  test('COMBAT-8 重擊給予 2 層易傷，易傷期間攻擊傷害 ×1.5 並在敵人回合結束時遞減', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    roll = BUFF;
    play('重擊');
    expect(health('enemy')).toBe(34);
    expect(debuff('enemy', 'vulnerable')).toBe(2);
    endTurn();
    expect(debuff('enemy', 'vulnerable')).toBe(1);
    play('打擊');
    expect(health('enemy')).toBe(25);
    endTurn();
    expect(debuff('enemy', 'vulnerable')).toBe(0);
    expect(document.querySelector('.enemy-stats .status-effect.vulnerable')).toBeNull();
  });

  test('COMBAT-9 制敵給予 1 層虛弱，敵人攻擊傷害 ×0.75 且意圖顯示調整後數值', () => {
    start('沉默獵手', 'jaw_worm', ATTACK);
    expect(screen.getByText('攻擊 8')).toBeInTheDocument();
    play('制敵');
    expect(debuff('enemy', 'weak')).toBe(1);
    expect(screen.getByText('攻擊 6')).toBeInTheDocument();
    endTurn();
    expect(health('player')).toBe(64);
    expect(debuff('enemy', 'weak')).toBe(0);
    endTurn();
    expect(health('player')).toBe(56);
  });

  test('COMBAT-12 電擊充能閃電球，二重施法釋放它 2 次各造成 8 點傷害', () => {
    start('故障機器人', 'jaw_worm', ATTACK);
    expect(document.querySelectorAll('.player-stats .orb.empty')).toHaveLength(3);
    play('電擊');
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(1);
    play('二重施法');
    expect(energy()).toBe('1 / 3 能量');
    expect(health('enemy')).toBe(26);
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(0);
  });

  test('COMBAT-13 閃電球在玩家回合結束時造成 3 點傷害且留在槽位', () => {
    start('故障機器人', 'jaw_worm', ATTACK);
    roll = BUFF;
    play('電擊');
    click('結束回合');
    expect(health('enemy')).toBe(39);
    wait(1500);
    expect(document.querySelectorAll('.player-stats .orb.lightning')).toHaveLength(1);
  });

  test('COMBAT-14 敵人增益獲得 2 點力量，之後每次攻擊多 2 點傷害', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    roll = ATTACK;
    endTurn();
    expect(debuff('enemy', 'strength')).toBe(2);
    expect(screen.getByText('攻擊 10')).toBeInTheDocument();
    expect(health('player')).toBe(80);
    endTurn();
    expect(health('player')).toBe(70);
  });
});

describe('流程', () => {
  const win = () => {
    for (let i = 0; i < 20 && !screen.queryByText('勝利！'); i += 1) {
      while (cards().some((c) => c.matches('.attack:not(.disabled)'))) {
        play(cards().find((c) => c.matches('.attack:not(.disabled)')).querySelector('.card-name').textContent);
      }
      if (!screen.queryByText('勝利！')) endTurn();
    }
  };

  const lose = () => {
    for (let i = 0; i < 20 && !screen.queryByText('遊戲結束'); i += 1) {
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
    start('鐵甲戰士', 'jaw_worm', BUFF);
    win();
    expect(screen.getByText('你擊敗了 顎蟲！')).toBeInTheDocument();
  });

  test('FLOW-3 血量歸零時失敗，可以重新開始', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    lose();
    expect(screen.getByText('你被 顎蟲 擊敗了！')).toBeInTheDocument();
    wait(500);
    click('重新開始');
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    expect(screen.getByText('開始冒險')).toBeDisabled();
  });

  test('FLOW-4 雙擊間隔小於 300ms 才出牌', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    play('打擊', 300);
    expect(health('enemy')).toBe(42);
    play('打擊', 299);
    expect(health('enemy')).toBe(36);
    play('打擊', 0);
    expect(health('enemy')).toBe(30);
  });

  test('FLOW-5 敵人行動後到玩家回合開始前，結束回合按鈕維持停用，下一輪剛好 5 張手牌', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    click('結束回合');
    wait(1000);
    expect(turn()).toBe('敵人');
    expect(screen.getByText('結束回合')).toBeDisabled();
    click('結束回合');
    wait(500);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
    wait(1500);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
  });

  test('FLOW-5 同一次事件內連呼叫兩次結束回合，敵人只行動一次', () => {
    let ctx;
    const Probe = () => { ctx = useGameContext(); return null; };
    render(<GameProvider><Probe /><App /></GameProvider>);
    click('鐵甲戰士');
    queue = [enemyPick('jaw_worm')];
    roll = ATTACK;
    click('開始冒險');
    const damage = ctx.currentEnemy.intent.value;
    const { endTurn: end } = ctx;
    act(() => { end(); end(); });
    wait(1500);
    expect(health('player')).toBe(80 - damage);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
  });

  test('FLOW-6 失敗後立刻重新開始不會白屏，再開新局一切正常', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    lose();
    click('重新開始');
    wait(2000);
    expect(document.querySelector('.app')).not.toBeNull();
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    click('沉默獵手');
    click('開始冒險');
    wait(2000);
    expect(health('player')).toBe(70);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
    const crashes = errors.mock.calls.filter(([m]) => !String(m).includes('ReactDOMTestUtils.act'));
    expect(crashes).toEqual([]);
  });

  const startWithProbe = (character, enemyId, intent) => {
    let ctx;
    const Probe = () => { ctx = useGameContext(); return null; };
    render(<GameProvider><Probe /><App /></GameProvider>);
    click(character);
    queue = [enemyPick(enemyId)];
    roll = intent;
    click('開始冒險');
    return () => ctx;
  };

  test('FLOW-9 勝利發放 25 金幣並可從本角色卡牌選 1 張加入牌組', () => {
    const ctx = startWithProbe('鐵甲戰士', 'jaw_worm', BUFF);
    win();
    expect(screen.getByText('+25 金幣')).toBeInTheDocument();
    expect(screen.getByText('目前金幣：25')).toBeInTheDocument();
    const choices = screen.getAllByRole('button').filter((b) => b.classList.contains('reward-card'));
    expect(choices.map((b) => b.querySelector('.reward-card-name').textContent)).toEqual(['憤怒', '肉體撞擊', '燃燒']);

    click('燃燒');
    expect(screen.getByText('已加入牌組：燃燒')).toBeInTheDocument();
    choices.forEach((b) => expect(b).toBeDisabled());
    expect(ctx().deck).toHaveLength(11);
    expect(ctx().deck.filter((c) => c.id === 'inflame')).toHaveLength(1);
  });

  test('FLOW-10 繼續冒險進入第 2 層，保留生命值、金幣與牌組，再勝利累加金幣', () => {
    const ctx = startWithProbe('鐵甲戰士', 'jaw_worm', BUFF);
    win();
    click('憤怒');
    const hp = ctx().player.currentHealth;
    queue = [enemyPick('cultist')];
    click('繼續冒險');
    expect(screen.getByText('第 2 層')).toBeInTheDocument();
    expect(screen.getByText('💰 25')).toBeInTheDocument();
    expect(screen.getByText('邪教徒')).toBeInTheDocument();
    expect(health('player')).toBe(hp);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(5);
    expect(ctx().deck.map((c) => c.id)).toContain('anger');

    win();
    expect(screen.getByText('你擊敗了 邪教徒！')).toBeInTheDocument();
    expect(screen.getByText('目前金幣：50')).toBeInTheDocument();
  });

  test('FLOW-11 不選卡直接繼續冒險等於略過，牌組不變', () => {
    const ctx = startWithProbe('沉默獵手', 'jaw_worm', BUFF);
    win();
    const deckSize = ctx().deck.length;
    click('繼續冒險');
    expect(screen.getByText('第 2 層')).toBeInTheDocument();
    expect(ctx().deck).toHaveLength(deckSize);
  });

  test.each([0, 0.999])('FLOW-8 第一場只從普通敵人挑選（亂數 %f）', (pick) => {
    render(<GameProvider><App /></GameProvider>);
    click('鐵甲戰士');
    queue = [pick];
    roll = BUFF;
    click('開始冒險');
    expect(screen.queryByText('BOSS')).not.toBeInTheDocument();
    expect(screen.queryByText('精英')).not.toBeInTheDocument();
  });
});
