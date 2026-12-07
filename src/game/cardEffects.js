import { absorbDamage, attackDamage } from './rules.js';
import { channelOrb, evokeOrbs } from './orbs.js';

const addStatus = (target, card, key, label, messages) => {
  if (card.effect !== key) return target;
  messages.push(`${target.name} 獲得 ${card.effectValue} 層${label}`);
  return { ...target, [key]: (target[key] ?? 0) + card.effectValue };
};

const baseDamage = (card, player) =>
  card.effect === 'dynamic' ? player[card.dynamicStat] ?? 0 : card.value;

const applyAttack = (player, enemy, card, messages) => {
  let next = absorbDamage(enemy, attackDamage(baseDamage(card, player), player, enemy));
  next = addStatus(next, card, 'vulnerable', '易傷', messages);
  next = addStatus(next, card, 'weak', '虛弱', messages);
  return addStatus(next, card, 'poison', '中毒', messages);
};

const applySelf = (player, card, messages) => {
  let next = player;
  if (card.effect === 'block') next = { ...next, block: next.block + card.value };
  if (card.effect === 'strength') {
    next = { ...next, strength: (next.strength ?? 0) + card.effectValue };
    messages.push(`玩家獲得 ${card.effectValue} 點力量`);
  }
  if (card.secondaryEffect === 'draw') {
    next = { ...next, drawNextTurn: (next.drawNextTurn ?? 0) + card.secondaryValue };
  }
  return next;
};

export const applyCard = (player, enemy, card) => {
  const messages = [`玩家使用了 ${card.name}`];
  const combat = card.type === 'attack'
    ? { player, enemy: applyAttack(player, enemy, card, messages), messages }
    : { player: applySelf(player, card, messages), enemy, messages };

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
