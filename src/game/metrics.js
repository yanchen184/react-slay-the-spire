/** 自我對戰結果的代理指標：勝率、到達樓層、每場戰鬥回合數、出牌多樣性。 */

const mean = (xs) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const round = (x, digits = 3) => Number(x.toFixed(digits));

const percentile = (xs, p) => {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
};

/** 出牌分布的正規化熵（0 = 永遠出同一張，1 = 每種牌平均出）。 */
export const normalizedEntropy = (counts) => {
  const values = Object.values(counts).filter((v) => v > 0);
  const total = values.reduce((a, b) => a + b, 0);
  if (values.length <= 1 || total === 0) return 0;
  const h = values.reduce((acc, v) => acc - (v / total) * Math.log(v / total), 0);
  return h / Math.log(values.length);
};

const mergeCounts = (list) => list.reduce((acc, counts) => {
  Object.entries(counts).forEach(([k, v]) => { acc[k] = (acc[k] ?? 0) + v; });
  return acc;
}, {});

const group = (results) => {
  const combats = results.flatMap((r) => r.turnsPerCombat);
  return {
    runs: results.length,
    winRate: round(mean(results.map((r) => (r.won ? 1 : 0)))),
    meanFloor: round(mean(results.map((r) => r.floor)), 2),
    turnsPerRun: { p10: percentile(results.map((r) => r.turns), 0.1), p50: percentile(results.map((r) => r.turns), 0.5), p90: percentile(results.map((r) => r.turns), 0.9) },
    turnsPerCombat: { mean: round(mean(combats), 2), p90: percentile(combats, 0.9), max: Math.max(0, ...combats) },
    cardEntropy: round(normalizedEntropy(mergeCounts(results.map((r) => r.cardsPlayed))))
  };
};

/** results: [{ bot, characterId, won, floor, turns, turnsPerCombat, cardsPlayed }] */
export const summarize = (results) => {
  const bots = [...new Set(results.map((r) => r.bot))];
  const characters = [...new Set(results.map((r) => r.characterId))];
  const byBot = Object.fromEntries(bots.map((bot) => [bot, group(results.filter((r) => r.bot === bot))]));
  const byCharacter = Object.fromEntries(bots.map((bot) => [bot, Object.fromEntries(
    characters.map((c) => [c, group(results.filter((r) => r.bot === bot && r.characterId === c))])
  )]));
  const strongRates = characters.map((c) => byCharacter.strong?.[c]?.winRate ?? 0);
  return {
    byBot,
    byCharacter,
    characterWinRateSpread: round(Math.max(...strongRates) - Math.min(...strongRates))
  };
};
