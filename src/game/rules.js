export const VULNERABLE_MULTIPLIER = 1.5;
export const WEAK_MULTIPLIER = 0.75;
export const HAND_SIZE = 5;
export const MAX_ENERGY = 3;

// 力量先加到基礎傷害，再套用虛弱與易傷倍率。
export const attackDamage = (base, attacker = {}, target = {}) => {
  const weak = attacker.weak > 0 ? WEAK_MULTIPLIER : 1;
  const vulnerable = target.vulnerable > 0 ? VULNERABLE_MULTIPLIER : 1;
  return Math.max(0, Math.floor((base + (attacker.strength ?? 0)) * weak * vulnerable));
};

export const absorbDamage = (entity, damage) => {
  const absorbed = Math.min(entity.block, damage);
  return {
    ...entity,
    block: entity.block - absorbed,
    currentHealth: Math.max(0, entity.currentHealth - (damage - absorbed)),
  };
};

/** 敵人意圖的單段傷害（已套用力量、虛弱、易傷）；意圖沒有傷害時回傳 null。 */
export const enemyAttackDamage = (enemy, player) =>
  enemy.intent?.damage === undefined ? null : attackDamage(enemy.intent.damage, enemy, player);

/** 卡牌格擋加上敏捷，最少 0。 */
export const blockAmount = (base, player = {}) => Math.max(0, base + (player.dexterity ?? 0));

const decrement = (value) => Math.max(0, (value ?? 0) - 1);

export const tickDebuffs = (entity) => ({
  ...entity,
  vulnerable: decrement(entity.vulnerable),
  weak: decrement(entity.weak),
});
