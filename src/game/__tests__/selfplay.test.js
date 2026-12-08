import { playRun } from '../bots';
import { summarize } from '../metrics';
import { FLOOR_PLAN, GAME_STATE } from '../reducer';

const CHARACTERS = ['ironclad', 'silent', 'defect'];
const RUNS = 200;

const ids = (cards) => cards.map((c) => c.instanceId);

/** L1 不變量：任何合法 action 之後都必須成立。違反時回傳描述，成立回傳 null。 */
const violation = (s, previous) => {
  const { player, currentEnemy: enemy } = s;
  if (player.currentHealth < 0 || player.currentHealth > player.maxHealth) return `玩家生命 ${player.currentHealth}/${player.maxHealth}`;
  if (s.energy < 0) return `能量 ${s.energy}`;
  if (s.gold < 0 || (previous && s.gold < previous.gold)) return `金幣 ${previous?.gold} → ${s.gold}`;
  if (s.floor < 1 || s.floor > FLOOR_PLAN.length) return `樓層 ${s.floor}`;
  if ((player.orbs ?? []).length > (player.orbSlots ?? 0)) return `充能球 ${(player.orbs ?? []).length} 超過 ${player.orbSlots} 格`;
  // 力量可為負：樂加維林的「靈魂吸取」會降低玩家力量，與原作相同。
  if (['block', 'vulnerable', 'weak'].some((k) => (player[k] ?? 0) < 0)) return '玩家格擋或減益層數為負';
  if (s.gameState !== GAME_STATE.COMBAT) return null;
  if (enemy.currentHealth > enemy.maxHealth || enemy.block < 0) return `敵人 ${enemy.currentHealth}/${enemy.maxHealth} 格擋 ${enemy.block}`;
  const inPiles = [...ids(s.hand), ...ids(s.drawPile), ...ids(s.discardPile), ...ids(s.exhaustPile)];
  if (new Set(inPiles).size !== inPiles.length) return '同一張牌同時在兩個牌堆';
  const missing = ids(s.deck).filter((id) => !inPiles.includes(id));
  if (missing.length > 0) return `牌組的牌不在任何牌堆：${missing.join(',')}`;
  if (s.hand.length > 10) return `手牌 ${s.hand.length} 張`;
  return null;
};

describe('L1 不變量：強弱兩種 bot 各角色 50 局，每個 action 後檢查', () => {
  test.each(CHARACTERS)('%s', (characterId) => {
    const found = [];
    ['strong', 'weak'].forEach((bot) => {
      for (let seed = 1; seed <= 50; seed += 1) {
        let previous = null;
        const result = playRun({
          seed,
          characterId,
          bot,
          onStep: (s) => {
            const v = violation(s, previous);
            if (v && found.length < 5) found.push(`${bot} seed ${seed}：${v}`);
            previous = s;
          }
        });
        expect([GAME_STATE.CLEARED, GAME_STATE.GAME_OVER]).toContain(result.finalState.gameState);
      }
    });
    expect(found).toEqual([]);
  });
});

describe(`自我對戰指標（每角色每種 bot ${RUNS} 局，種子 1..${RUNS}）`, () => {
  const results = ['strong', 'weak'].flatMap((bot) => CHARACTERS.flatMap((characterId) =>
    Array.from({ length: RUNS }, (_, i) => ({ bot, characterId, ...playRun({ seed: i + 1, characterId, bot }) }))));
  const summary = summarize(results);

  test('強 bot 各角色勝率在 35%–65%：會玩的人有機會通關，但不是必勝', () => {
    CHARACTERS.forEach((c) => {
      expect(summary.byCharacter.strong[c].winRate).toBeGreaterThanOrEqual(0.35);
      expect(summary.byCharacter.strong[c].winRate).toBeLessThanOrEqual(0.65);
    });
  });

  test('弱 bot（隨機出牌）勝率 ≤ 10%：決策有影響', () => {
    expect(summary.byBot.weak.winRate).toBeLessThanOrEqual(0.1);
  });

  test('角色公平：強 bot 三角色勝率差 ≤ 0.25', () => {
    expect(summary.characterWinRateSpread).toBeLessThanOrEqual(0.25);
  });

  test('節奏：強 bot 每場戰鬥回合數 p90 ≤ 20，平均 3–10', () => {
    const { turnsPerCombat } = summary.byBot.strong;
    expect(turnsPerCombat.p90).toBeLessThanOrEqual(20);
    expect(turnsPerCombat.mean).toBeGreaterThanOrEqual(3);
    expect(turnsPerCombat.mean).toBeLessThanOrEqual(10);
  });

  test('決策多樣性：強 bot 出牌分布正規化熵 ≥ 0.5', () => {
    expect(summary.byBot.strong.cardEntropy).toBeGreaterThanOrEqual(0.5);
  });
});
