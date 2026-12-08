import { absorbDamage, attackDamage, blockAmount, enemyAttackDamage, tickDebuffs } from '../rules';

describe('attackDamage', () => {
  test.each([
    [6, {}, {}, 6],
    [6, {}, { vulnerable: 1 }, 9],
    [7, {}, { vulnerable: 2 }, 10],
    [8, { weak: 1 }, {}, 6],
    [11, { weak: 1 }, {}, 8],
    [10, { weak: 1 }, { vulnerable: 1 }, 11],
    [6, { weak: 0 }, { vulnerable: 0 }, 6],
    [8, { strength: 2 }, {}, 10],
    [8, { strength: 2, weak: 1 }, { vulnerable: 1 }, 11],
  ])('基礎 %i、攻擊者 %j、目標 %j → %i', (base, attacker, target, expected) => {
    expect(attackDamage(base, attacker, target)).toBe(expected);
  });
});

describe('absorbDamage', () => {
  test('格擋先吸收，剩餘傷害扣血，不改動原物件', () => {
    const entity = Object.freeze({ block: 5, currentHealth: 20 });
    expect(absorbDamage(entity, 8)).toEqual({ block: 0, currentHealth: 17 });
    expect(entity).toEqual({ block: 5, currentHealth: 20 });
  });

  test('血量不低於 0', () => {
    expect(absorbDamage({ block: 0, currentHealth: 3 }, 10).currentHealth).toBe(0);
  });
});

test('enemyAttackDamage 套用敵人力量、虛弱與玩家易傷；意圖沒有傷害時為 null', () => {
  expect(enemyAttackDamage({ intent: { damage: 8 }, weak: 1 }, { vulnerable: 0 })).toBe(6);
  expect(enemyAttackDamage({ intent: { damage: 8 } }, { vulnerable: 1 })).toBe(12);
  expect(enemyAttackDamage({ intent: { damage: 5 }, strength: 3 }, {})).toBe(8);
  expect(enemyAttackDamage({ intent: { block: 6 } }, {})).toBeNull();
  expect(enemyAttackDamage({}, {})).toBeNull();
});

describe('blockAmount', () => {
  test.each([[5, {}, 5], [5, { dexterity: 2 }, 7], [5, { dexterity: -9 }, 0]])('基礎 %i、玩家 %j → %i', (base, player, expected) => {
    expect(blockAmount(base, player)).toBe(expected);
  });
});

test('tickDebuffs 每次減 1 且不低於 0', () => {
  expect(tickDebuffs({ vulnerable: 2, weak: 0, block: 3 })).toEqual({ vulnerable: 1, weak: 0, block: 3 });
  expect(tickDebuffs({})).toEqual({ vulnerable: 0, weak: 0 });
});
