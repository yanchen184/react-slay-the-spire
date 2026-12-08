import { cardsData } from '../data/cards.js';

/** 戰鬥金幣區間（原作進階 0）：普通 10–20、精英 25–35、首領 95–105。 */
export const GOLD_RANGE = { easy: [10, 20], elite: [25, 35], boss: [95, 105] };
export const CARD_CHOICES = 3;

export const cardRewardPool = (characterId) =>
  cardsData.filter((card) => card.character === characterId && card.rarity !== 'basic').map((card) => card.id);

export const createReward = (rng, characterId, difficulty) => ({
  gold: rng.int(...GOLD_RANGE[difficulty]),
  cardChoices: rng.shuffle(cardRewardPool(characterId)).slice(0, CARD_CHOICES),
  pickedCardId: null
});
