export const VULNERABLE_MULTIPLIER = 1.5;
export const WEAK_MULTIPLIER = 0.75;
export const HAND_SIZE = 5;
export const ENEMY_BUFF_STRENGTH = 2;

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

export const enemyAttackDamage = (enemy, player) =>
  attackDamage(enemy.intent?.value ?? 0, enemy, player);

const decrement = (value) => Math.max(0, (value ?? 0) - 1);

export const tickDebuffs = (entity) => ({
  ...entity,
  vulnerable: decrement(entity.vulnerable),
  weak: decrement(entity.weak),
});
