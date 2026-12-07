import { cardsData } from '../data/cards.js';

// 25 取自勝利畫面原本寫死的文字。
export const VICTORY_GOLD = 25;

export const cardRewardChoices = (characterId) =>
  cardsData.filter((card) => card.character === characterId && card.rarity !== 'basic').map((card) => card.id);

export const createReward = (player) => ({
  gold: VICTORY_GOLD,
  cardChoices: cardRewardChoices(player.id),
  pickedCardId: null
});
