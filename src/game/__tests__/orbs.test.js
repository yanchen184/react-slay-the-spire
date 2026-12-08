import { channelOrb, evokeOrbs, triggerPassives } from '../orbs';

const combat = (orbs, enemy = {}) => ({
  player: Object.freeze({ orbSlots: 3, orbs: Object.freeze(orbs) }),
  enemy: Object.freeze({ name: '敵人', currentHealth: 40, block: 0, vulnerable: 2, ...enemy }),
  messages: []
});

describe('channelOrb', () => {
  test('有空槽時加到最後，不造成傷害', () => {
    const result = channelOrb(combat(['lightning']), 'lightning');
    expect(result.player.orbs).toEqual(['lightning', 'lightning']);
    expect(result.enemy.currentHealth).toBe(40);
  });

  test('槽位已滿時先釋放最早的球再充能', () => {
    const result = channelOrb(combat(['lightning', 'lightning', 'lightning']), 'lightning');
    expect(result.player.orbs).toHaveLength(3);
    expect(result.enemy.currentHealth).toBe(33);
  });

  test('沒有槽位的角色不充能', () => {
    const state = { ...combat([]), player: { orbSlots: 0, orbs: [] } };
    expect(channelOrb(state, 'lightning')).toBe(state);
  });
});

describe('evokeOrbs', () => {
  test('閃電球釋放 7 點、不套用易傷，先被格擋吸收', () => {
    const result = evokeOrbs(combat(['lightning'], { block: 5 }), 2);
    expect(result.enemy).toMatchObject({ block: 0, currentHealth: 31 });
    expect(result.player.orbs).toEqual([]);
  });

  test('二重施法只釋放最早的 1 顆球', () => {
    const result = evokeOrbs(combat(['lightning', 'lightning']), 2);
    expect(result.player.orbs).toEqual(['lightning']);
    expect(result.enemy.currentHealth).toBe(26);
  });

  test('第一次釋放擊殺敵人後不再造成傷害', () => {
    const result = evokeOrbs(combat(['lightning'], { currentHealth: 5 }), 2);
    expect(result.enemy.currentHealth).toBe(0);
    expect(result.messages).toHaveLength(1);
  });

  test('沒有充能球時只記錄訊息', () => {
    const result = evokeOrbs(combat([]), 2);
    expect(result.enemy.currentHealth).toBe(40);
    expect(result.messages).toEqual(['沒有充能球可以釋放']);
  });
});

describe('triggerPassives', () => {
  test('每顆閃電球造成 2 點傷害且不移除', () => {
    const result = triggerPassives(combat(['lightning', 'lightning']));
    expect(result.enemy.currentHealth).toBe(36);
    expect(result.player.orbs).toHaveLength(2);
  });

  test('敵人死亡後不再觸發', () => {
    const result = triggerPassives(combat(['lightning', 'lightning'], { currentHealth: 2 }));
    expect(result.enemy.currentHealth).toBe(0);
    expect(result.messages).toHaveLength(1);
  });
});
