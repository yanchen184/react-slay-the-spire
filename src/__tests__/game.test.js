import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { GameProvider } from '../contexts/GameContext';
import { enemiesData } from '../data/enemies';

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
  queue = [(enemiesData.findIndex((e) => e.id === enemyId) + 0.5) / enemiesData.length];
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

  test('COMBAT-G1 缺口：未用完的格擋會累積到後續回合', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    roll = BUFF;
    play('防禦'); play('防禦'); play('防禦');
    endTurn();
    expect(block('player')).toBe(7);
    endTurn();
    expect(block('player')).toBe(7);
  });

  test('COMBAT-G2 缺口：敵人的格擋會一直累積', () => {
    start('鐵甲戰士', 'jaw_worm', DEFEND);
    endTurn();
    endTurn();
    expect(block('enemy')).toBe(14);
  });

  test('COMBAT-G3 缺口：重擊的易傷沒有效果', () => {
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    roll = BUFF;
    play('重擊');
    expect(health('enemy')).toBe(34);
    endTurn();
    play('打擊');
    expect(health('enemy')).toBe(28);
  });

  test('COMBAT-G4 缺口：制敵的虛弱沒有效果', () => {
    start('沉默獵手', 'jaw_worm', ATTACK);
    play('制敵');
    endTurn();
    expect(health('player')).toBe(62);
  });

  test('COMBAT-G5 缺口：電擊與二重施法只扣能量', () => {
    start('故障機器人', 'jaw_worm', ATTACK);
    play('電擊');
    play('二重施法');
    expect(energy()).toBe('1 / 3 能量');
    expect(health('enemy')).toBe(42);
    expect(block('player')).toBe(0);
  });

  test('COMBAT-G6 缺口：敵人的增益沒有效果', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    roll = ATTACK;
    endTurn();
    expect(screen.getByText('攻擊 8')).toBeInTheDocument();
    expect(health('player')).toBe(80);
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
  });

  test('FLOW-G1 缺口：敵人行動後立刻結束回合，下一輪會有 10 張手牌', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    click('結束回合');
    wait(1000);
    click('結束回合');
    wait(500);
    expect(turn()).toBe('敵人');
    expect(cards()).toHaveLength(5);
    wait(1000);
    expect(turn()).toBe('玩家');
    expect(cards()).toHaveLength(10);
  });

  test('FLOW-G2 缺口：失敗後 500ms 內重新開始，可能整個畫面當掉', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    start('鐵甲戰士', 'jaw_worm', ATTACK);
    lose();
    click('重新開始');
    expect(() => wait(500)).toThrow(/damage/);
    expect(document.querySelector('.app')).toBeNull();
  });

  test('FLOW-G3 缺口：勝利後的獎勵沒有發放，繼續冒險會回到選角', () => {
    start('鐵甲戰士', 'jaw_worm', BUFF);
    win();
    expect(screen.getByText('25 金幣')).toBeInTheDocument();
    expect(screen.getByText('獲得新卡牌')).toBeInTheDocument();
    click('繼續冒險');
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    expect(screen.getByText('開始冒險')).toBeDisabled();
  });

  test('FLOW-G4 缺口：第一場就可能遇到 BOSS', () => {
    start('鐵甲戰士', 'hexaghost', BUFF);
    expect(screen.getByText('BOSS')).toBeInTheDocument();
    expect(health('enemy')).toBe(250);
  });
});
