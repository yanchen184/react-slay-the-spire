import { absorbDamage, attackDamage, blockAmount } from './rules.js';
import { channelOrb, evokeOrbs } from './orbs.js';

const addStatus = (target, card, key, label, messages) => {
  if (card.effect !== key) return target;
  messages.push(`${target.name} 獲得 ${card.effectValue} 層${label}`);
  return { ...target, [key]: (target[key] ?? 0) + card.effectValue };
};

const baseDamage = (card, player) =>
  card.effect === 'dynamic' ? player[card.dynamicStat] ?? 0 : card.value;

const applyDebuffs = (enemy, card, messages) => {
  let next = addStatus(enemy, card, 'vulnerable', '易傷', messages);
  next = addStatus(next, card, 'weak', '虛弱', messages);
  return addStatus(next, card, 'poison', '中毒', messages);
};

// 多段攻擊每段各自計算力量、虛弱、易傷並被格擋吸收；敵人倒下就停。
const applyAttack = (player, enemy, card, messages) => {
  const hits = card.hits ?? 1;
  const damage = attackDamage(baseDamage(card, player), player, enemy);
  let next = enemy;
  for (let i = 0; i < hits && next.currentHealth > 0; i += 1) next = absorbDamage(next, damage);
  messages.push(`對 ${enemy.name} 造成 ${hits > 1 ? `${damage}×${hits}` : damage} 點傷害`);
  return applyDebuffs(next, card, messages);
};

const gainBlock = (player, base) => ({ ...player, block: player.block + blockAmount(base, player) });

const applySelf = (player, card, messages) => {
  let next = player;
  if (card.effect === 'block') next = gainBlock(next, card.value);
  if (card.effect === 'strength' || card.effect === 'dexterity') {
    next = { ...next, [card.effect]: (next[card.effect] ?? 0) + card.effectValue };
    messages.push(`玩家獲得 ${card.effectValue} 點${card.effect === 'strength' ? '力量' : '敏捷'}`);
  }
  if (card.secondaryEffect === 'blockNextTurn') {
    next = { ...next, blockNextTurn: (next.blockNextTurn ?? 0) + blockAmount(card.secondaryValue, player) };
  }
  return next;
};

export const applyCard = (player, enemy, card) => {
  const messages = [`玩家使用了 ${card.name}`];
  let combat;
  if (card.type === 'attack') {
    const attacked = applyAttack(player, enemy, card, messages);
    combat = { player: card.block ? gainBlock(player, card.block) : player, enemy: attacked, messages };
  } else if (card.target === 'enemy') {
    combat = { player, enemy: applyDebuffs(enemy, card, messages), messages };
  } else {
    combat = { player: applySelf(player, card, messages), enemy, messages };
  }

  if (card.effect === 'channel') return channelOrb(combat, card.effectValue);
  if (card.effect === 'evoke') return evokeOrbs(combat, card.effectValue);
  return combat;
};

// 中毒在敵人回合開始時造成等同層數的傷害（無視格擋），之後減 1 層。
export const triggerPoison = (enemy) => {
  if (!(enemy.poison > 0)) return { enemy, messages: [] };
  return {
    enemy: {
      ...enemy,
      currentHealth: Math.max(0, enemy.currentHealth - enemy.poison),
      poison: enemy.poison - 1
    },
    messages: [`${enemy.name} 受到 ${enemy.poison} 點中毒傷害`]
  };
};
