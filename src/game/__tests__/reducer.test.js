import { ACTION_TYPES, FLOOR_PLAN, GAME_STATE, gameReducer, initialState } from '../reducer';
import { cardRewardPool } from '../rewards';
import { cardsData } from '../../data/cards';

const reduce = (state, ...actions) => actions.reduce(gameReducer, state);
const act = (type, payload) => ({ type, payload });
const END_ROUND = [act(ACTION_TYPES.END_TURN), act(ACTION_TYPES.ENEMY_ACTION), act(ACTION_TYPES.START_PLAYER_TURN)];

const start = (character = 'ironclad', seed = 1) => reduce(
  initialState,
  act(ACTION_TYPES.SELECT_CHARACTER, character),
  act(ACTION_TYPES.START_GAME, { seed })
);

/** 沒有特殊被動的對手，讓數值測試不受蜷縮、沉睡、形態切換影響。 */
const PLAIN_ENEMY = {
  id: 'jaw_worm', name: '顎蟲', difficulty: 'easy', maxHealth: 40, currentHealth: 40, block: 0,
  strength: 0, vulnerable: 0, weak: 0, poison: 0, moveHistory: ['chomp'],
  intent: { id: 'chomp', name: '啃咬', damage: 11 }
};

const combat = (character = 'ironclad', enemy = {}, seed = 1) => {
  const state = start(character, seed);
  return { ...state, player: { ...state.player, orbs: [] }, currentEnemy: { ...PLAIN_ENEMY, ...enemy } };
};

const card = (id, n = 1) => ({ ...cardsData.find((c) => c.id === id), instanceId: `${id}-${n}` });
const playOnly = (state, c) => gameReducer({ ...state, hand: [c], energy: 3 }, act(ACTION_TYPES.PLAY_CARD, c));
const enemyTurn = (state, intent) => reduce(
  { ...state, currentEnemy: { ...state.currentEnemy, intent } },
  act(ACTION_TYPES.END_TURN), act(ACTION_TYPES.ENEMY_ACTION)
);

describe('在戰鬥以外收到戰鬥 action 時維持原狀態', () => {
  test.each([
    ACTION_TYPES.END_TURN,
    ACTION_TYPES.ENEMY_ACTION,
    ACTION_TYPES.START_PLAYER_TURN,
    ACTION_TYPES.PLAY_CARD,
    ACTION_TYPES.REST,
    ACTION_TYPES.CONTINUE_ADVENTURE
  ])('%s 在初始狀態不拋錯', (type) => {
    expect(gameReducer(initialState, { type, payload: undefined })).toBe(initialState);
  });

  test('START_GAME 未選角色時不開始', () => {
    expect(gameReducer(initialState, act(ACTION_TYPES.START_GAME))).toBe(initialState);
  });
});

describe('種子', () => {
  test('同一個種子、同一串動作得到完全相同的狀態', () => {
    const play = () => reduce(start('defect', 99), ...END_ROUND, ...END_ROUND);
    expect(play()).toEqual(play());
  });

  test('不同種子會產生不同的開局', () => {
    const openings = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const s = start('ironclad', seed);
      return `${s.currentEnemy.id}:${s.currentEnemy.maxHealth}:${s.hand.map((c) => c.id).join()}`;
    }));
    expect(openings.size).toBeGreaterThan(1);
  });

  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('種子 %i 第一層都是力量 0 的普通敵人，生命值在原作區間', (seed) => {
    const { currentEnemy } = start('ironclad', seed);
    expect(currentEnemy).toMatchObject({ difficulty: 'easy', strength: 0 });
    expect(currentEnemy.currentHealth).toBe(currentEnemy.maxHealth);
    expect(currentEnemy.maxHealth).toBeGreaterThanOrEqual(20);
    expect(currentEnemy.maxHealth).toBeLessThanOrEqual(54);
  });
});

describe('回合流程', () => {
  test('ENEMY_ACTION 後仍是敵人回合；START_PLAYER_TURN 才補能量、抽 5 張、進下一回合', () => {
    const afterEnemy = reduce(combat(), act(ACTION_TYPES.END_TURN), act(ACTION_TYPES.ENEMY_ACTION));
    expect(afterEnemy.isPlayerTurn).toBe(false);
    expect(afterEnemy.hand).toHaveLength(0);
    expect(afterEnemy.turn).toBe(1);

    const next = gameReducer(afterEnemy, act(ACTION_TYPES.START_PLAYER_TURN));
    expect(next).toMatchObject({ isPlayerTurn: true, energy: 3, turn: 2 });
    expect(next.hand).toHaveLength(5);
  });

  test('玩家回合中重複的 START_PLAYER_TURN 與 ENEMY_ACTION 被忽略', () => {
    const state = combat();
    expect(gameReducer(state, act(ACTION_TYPES.START_PLAYER_TURN))).toBe(state);
    expect(gameReducer(state, act(ACTION_TYPES.ENEMY_ACTION))).toBe(state);
  });

  test('敵人回合中 END_TURN 與 PLAY_CARD 被忽略', () => {
    const state = combat();
    const waiting = gameReducer(state, act(ACTION_TYPES.END_TURN));
    expect(gameReducer(waiting, act(ACTION_TYPES.END_TURN))).toBe(waiting);
    expect(gameReducer(waiting, act(ACTION_TYPES.PLAY_CARD, state.hand[0]))).toBe(waiting);
  });

  test('不在手牌裡的卡與能量不足的卡不能打出', () => {
    const state = { ...combat(), hand: [card('bash')] };
    expect(gameReducer(state, act(ACTION_TYPES.PLAY_CARD, { ...card('bash'), instanceId: 'x' }))).toBe(state);
    const broke = { ...state, energy: 1 };
    expect(gameReducer(broke, act(ACTION_TYPES.PLAY_CARD, card('bash')))).toBe(broke);
  });

  test('擊殺敵人時進入勝利並記錄', () => {
    const won = playOnly(combat('ironclad', { currentHealth: 5 }), card('strike'));
    expect(won.gameState).toBe(GAME_STATE.VICTORY);
    expect(won.combatLog.map((e) => e.message)).toContain('戰鬥勝利！擊敗了 顎蟲');
  });

  test('玩家血量歸零後進入失敗，之後的 START_PLAYER_TURN 被忽略', () => {
    const state = combat();
    const dying = { ...state, player: { ...state.player, currentHealth: 1 } };
    const lost = enemyTurn(dying, { id: 'hit', name: '打', damage: 5 });
    expect(lost.gameState).toBe(GAME_STATE.GAME_OVER);
    expect(gameReducer(lost, act(ACTION_TYPES.START_PLAYER_TURN))).toBe(lost);
  });

  test('START_PLAYER_TURN 清除玩家格擋；ENEMY_ACTION 先清除敵人格擋再行動', () => {
    const state = combat('ironclad', { block: 6 });
    const blocked = { ...state, player: { ...state.player, block: 9 } };
    const afterEnemy = enemyTurn(blocked, { id: 'guard', name: '防禦', block: 5 });
    expect(afterEnemy.currentEnemy.block).toBe(5);
    expect(afterEnemy.player.block).toBe(9);
    expect(gameReducer(afterEnemy, act(ACTION_TYPES.START_PLAYER_TURN)).player.block).toBe(0);
  });

  test('紀錄每筆都有唯一 id，最新的在最前面', () => {
    const state = reduce(combat(), ...END_ROUND, ...END_ROUND);
    const ids = state.combatLog.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
  });
});

describe('敵人意圖結算', () => {
  test('力量增益累加，之後攻擊傷害隨之提高', () => {
    const buffed = enemyTurn(combat('ironclad', { strength: 2 }), { id: 'buff', name: '增益', strength: 2 });
    expect(buffed.currentEnemy.strength).toBe(4);
    expect(buffed.combatLog[0].message).toBe('顎蟲 獲得 2 點力量');

    const hit = reduce(buffed, act(ACTION_TYPES.START_PLAYER_TURN));
    const after = enemyTurn(hit, { id: 'hit', name: '打', damage: 8 });
    expect(after.player.currentHealth).toBe(buffed.player.currentHealth - 12);
  });

  test('多段攻擊每段分別被格擋吸收（旋風 5×4 對 12 格擋 → 扣 8）', () => {
    const state = combat('ironclad', { id: 'guardian' });
    const guarded = { ...state, player: { ...state.player, block: 12 } };
    const after = enemyTurn(guarded, { id: 'whirlwind', name: '旋風', damage: 5, hits: 4 });
    expect(after.player.currentHealth).toBe(state.player.currentHealth - 8);
    expect(after.combatLog.map((e) => e.message)).toContain('顎蟲 使用旋風，造成 5×4 點傷害（12 點被格擋）');
  });

  test('敵人這回合施加的虛弱不會在同一回合結束時減少（原作 justApplied）', () => {
    const licked = enemyTurn(combat(), { id: 'lick', name: '舔舐', weak: 1 });
    expect(licked.player.weak).toBe(1);
    const next = enemyTurn(reduce(licked, act(ACTION_TYPES.START_PLAYER_TURN)), { id: 'guard', name: '防禦', block: 1 });
    expect(next.player.weak).toBe(0);
  });

  test('腐蝕吐息把一張黏液塞進棄牌堆；黏液打出後消耗', () => {
    const spat = enemyTurn(combat(), { id: 'spit', name: '腐蝕吐息', damage: 7, slimed: 1 });
    const slimed = spat.discardPile.filter((c) => c.id === 'slimed');
    expect(slimed).toHaveLength(1);
    const ready = reduce(spat, act(ACTION_TYPES.START_PLAYER_TURN));
    const used = playOnly({ ...ready, discardPile: ready.discardPile.filter((c) => c.id !== 'slimed'), drawPile: ready.drawPile.filter((c) => c.id !== 'slimed') }, slimed[0]);
    expect(used.exhaustPile.map((c) => c.id)).toEqual(['slimed']);
    expect(used.discardPile.some((c) => c.instanceId === slimed[0].instanceId)).toBe(false);
  });

  test('吸取靈魂讓玩家失去 1 點力量與敏捷', () => {
    const after = enemyTurn(combat(), { id: 'siphon_soul', name: '吸取靈魂', playerStrength: -1, playerDexterity: -1 });
    expect(after.player).toMatchObject({ strength: -1, dexterity: -1 });
  });
});

describe('敵人被動', () => {
  test('地精大塊頭激怒：玩家每用一張技能，它獲得 2 點力量', () => {
    const state = combat('ironclad', { id: 'gremlin_nob', enrage: 2 });
    expect(playOnly(state, card('defend')).currentEnemy.strength).toBe(2);
    expect(playOnly(state, card('strike')).currentEnemy.strength).toBe(0);
  });

  test('守護者尖刺：玩家每用一張攻擊受到 3 點傷害（可被格擋）', () => {
    const state = combat('ironclad', { id: 'guardian', mode: 'defensive', sharpHide: 3, damageTaken: 0, modeShiftThreshold: 40 });
    expect(playOnly(state, card('strike')).player.currentHealth).toBe(state.player.currentHealth - 3);
    const guarded = { ...state, player: { ...state.player, block: 5 } };
    expect(playOnly(guarded, card('strike')).player).toMatchObject({ currentHealth: state.player.currentHealth, block: 2 });
  });

  test('守護者累積 30 傷害切換防禦形態，獲得 20 格擋，下一招是閉合', () => {
    const state = combat('ironclad', { id: 'guardian', name: '守護者', maxHealth: 240, currentHealth: 240, mode: 'offensive', damageTaken: 25, modeShiftThreshold: 30, sharpHide: 0 });
    const hit = playOnly(state, card('strike'));
    expect(hit.currentEnemy).toMatchObject({ mode: 'defensive', block: 20, modeShiftThreshold: 40 });
    expect(hit.currentEnemy.intent.id).toBe('close_up');
  });

  test('紅蝨蟲第一次被攻擊時蜷縮獲得格擋，只觸發一次', () => {
    const state = combat('ironclad', { id: 'louse', name: '紅蝨蟲', curlUp: 5, biteDamage: 6 });
    const curled = playOnly(state, card('strike'));
    expect(curled.currentEnemy).toMatchObject({ block: 5, curlUp: 0, currentHealth: 34 });
  });

  test('樂加維林被打到就醒來並暈眩一回合', () => {
    const state = combat('ironclad', { id: 'lagavulin', name: '樂加維林', asleep: true, idleTurns: 0, metallicize: 8, intent: { id: 'sleep', name: '沉睡' } });
    const hit = playOnly(state, card('strike'));
    expect(hit.currentEnemy).toMatchObject({ asleep: false, metallicize: 0 });
    expect(hit.currentEnemy.intent.id).toBe('stun');
  });
});

describe('充能球與遺物', () => {
  test('故障機器人有 3 個充能球槽，破裂核心讓開局就有 1 顆閃電球；鐵甲戰士沒有槽', () => {
    expect(start('defect').player).toMatchObject({ orbSlots: 3, orbs: ['lightning'] });
    expect(start('ironclad').player).toMatchObject({ orbSlots: 0, orbs: [] });
  });

  test('蛇之戒指讓沉默獵手第一回合抽 7 張，之後回合抽 5 張', () => {
    const state = start('silent');
    expect(state.hand).toHaveLength(7);
    expect(reduce(state, ...END_ROUND).hand).toHaveLength(5);
  });

  test('燃燒之血在勝利時回復 6 點生命，不超過上限', () => {
    const state = combat('ironclad', { currentHealth: 1 });
    const hurt = { ...state, player: { ...state.player, currentHealth: 50 } };
    expect(playOnly(hurt, card('strike')).player.currentHealth).toBe(56);
    const almost = { ...state, player: { ...state.player, currentHealth: 78 } };
    expect(playOnly(almost, card('strike')).player.currentHealth).toBe(80);
  });

  test('閃電球被動在 END_TURN 擊殺敵人時進入勝利，之後的 ENEMY_ACTION 被忽略', () => {
    const state = combat('defect', { currentHealth: 2 });
    const won = gameReducer({ ...state, player: { ...state.player, orbs: ['lightning'] } }, act(ACTION_TYPES.END_TURN));
    expect(won.gameState).toBe(GAME_STATE.VICTORY);
    expect(won.currentEnemy.currentHealth).toBe(0);
    expect(gameReducer(won, act(ACTION_TYPES.ENEMY_ACTION))).toBe(won);
  });

  test('球形閃電造成 7 點傷害並充能閃電球', () => {
    const next = playOnly(combat('defect'), card('ballLightning'));
    expect(next.currentEnemy.currentHealth).toBe(33);
    expect(next.player.orbs).toEqual(['lightning']);
  });
});

describe('卡牌效果（數值對照原作）', () => {
  test.each([
    ['strike', 'ironclad', 6, {}],
    ['bash', 'ironclad', 8, { vulnerable: 2 }],
    ['anger', 'ironclad', 6, {}],
    ['twinstrike', 'ironclad', 10, {}],
    ['clothesline', 'ironclad', 12, { weak: 2 }],
    ['neutralize', 'silent', 3, { weak: 1 }],
    ['poisonedstab', 'silent', 6, { poison: 3 }],
    ['suckerpunch', 'silent', 7, { weak: 1 }],
    ['slice', 'silent', 6, {}],
    ['daggerthrow', 'silent', 9, {}],
    ['deadlypoison', 'silent', 0, { poison: 5 }],
    ['beamcell', 'defect', 3, { vulnerable: 1 }]
  ])('%s（%s）造成 %i 點傷害並施加 %j', (id, character, damage, statuses) => {
    const next = playOnly(combat(character), card(id));
    expect(next.currentEnemy.currentHealth).toBe(40 - damage);
    expect(next.currentEnemy).toMatchObject(statuses);
  });

  test.each([
    ['defend', 'ironclad', 5],
    ['shrugitoff', 'ironclad', 8],
    ['ironwave', 'ironclad', 5],
    ['survivor', 'silent', 8],
    ['dodge', 'silent', 4],
    ['leap', 'defect', 9]
  ])('%s（%s）獲得 %i 點格擋', (id, character, block) => {
    expect(playOnly(combat(character), card(id)).player.block).toBe(block);
  });

  test('雙重打擊每段各自套用易傷並被格擋吸收', () => {
    const next = playOnly(combat('ironclad', { vulnerable: 1, block: 4 }), card('twinstrike'));
    expect(next.currentEnemy).toMatchObject({ block: 0, currentHealth: 40 - (7 + 7 - 4) });
  });

  test('憤怒把一張複製放進棄牌堆，instanceId 不重複', () => {
    const next = playOnly(combat(), card('anger'));
    expect(next.discardPile.filter((c) => c.id === 'anger')).toHaveLength(2);
    expect(new Set(next.discardPile.map((c) => c.instanceId)).size).toBe(next.discardPile.length);
  });

  test('肉體撞擊造成等同目前格擋的傷害', () => {
    const state = combat();
    const next = playOnly({ ...state, player: { ...state.player, block: 11 } }, card('bodyslam'));
    expect(next.currentEnemy.currentHealth).toBe(29);
  });

  test('燃燒給 2 點力量、進消耗區不進棄牌堆，之後攻擊加上力量', () => {
    const powered = playOnly(combat(), card('inflame'));
    expect(powered.player.strength).toBe(2);
    expect(powered.discardPile).toHaveLength(0);
    expect(powered.exhaustPile.map((c) => c.id)).toEqual(['inflame']);
    expect(playOnly(powered, card('strike')).currentEnemy.currentHealth).toBe(32);
  });

  test('步法給 2 點敏捷，之後防禦多 2 點格擋', () => {
    const footed = playOnly(combat('silent'), card('footwork'));
    expect(footed.player.dexterity).toBe(2);
    expect(playOnly(footed, card('defend')).player.block).toBe(7);
  });

  test('翻滾閃避本回合 4 格擋，下回合開始再得 4 格擋', () => {
    const dodged = playOnly(combat('silent'), card('dodge'));
    expect(dodged.player).toMatchObject({ block: 4, blockNextTurn: 4 });
    const next = reduce(dodged, ...END_ROUND);
    expect(next.player).toMatchObject({ block: 4, blockNextTurn: 0 });
  });

  test('中毒在敵人回合開始時造成傷害（無視格擋）並減 1 層', () => {
    const stabbed = playOnly(combat('silent'), card('poisonedstab'));
    const after = enemyTurn({ ...stabbed, currentEnemy: { ...stabbed.currentEnemy, block: 20 } }, { id: 'guard', name: '防禦', block: 5 });
    expect(after.currentEnemy).toMatchObject({ currentHealth: 34 - 3, poison: 2 });
  });

  test('中毒擊殺敵人時直接勝利，敵人不行動', () => {
    const state = combat('silent', { currentHealth: 2, poison: 3 });
    const won = enemyTurn(state, { id: 'hit', name: '打', damage: 50 });
    expect(won.gameState).toBe(GAME_STATE.VICTORY);
    expect(won.player.currentHealth).toBe(state.player.currentHealth);
  });
});

describe('獎勵、樓層與營火', () => {
  const victory = (character = 'ironclad', seed = 1) => playOnly(combat(character, { currentHealth: 1 }, seed), card('strike'));

  test.each(['ironclad', 'silent', 'defect'])('%s 普通戰勝利得 10–20 金幣，3 張不重複的本角色非基本牌', (character) => {
    const won = victory(character);
    expect(won.gold).toBeGreaterThanOrEqual(10);
    expect(won.gold).toBeLessThanOrEqual(20);
    const pool = cardRewardPool(character);
    expect(won.reward.cardChoices).toHaveLength(Math.min(3, pool.length));
    expect(new Set(won.reward.cardChoices).size).toBe(won.reward.cardChoices.length);
    won.reward.cardChoices.forEach((id) => expect(pool).toContain(id));
  });

  test('只能選一次，不在選項內或不在勝利畫面時忽略', () => {
    const won = victory();
    const choose = (state, id) => gameReducer(state, act(ACTION_TYPES.CHOOSE_REWARD_CARD, id));
    const [first, second] = won.reward.cardChoices;
    expect(choose(won, 'strike')).toBe(won);
    const picked = choose(won, first);
    expect(picked.deck).toHaveLength(won.deck.length + 1);
    expect(picked.reward.pickedCardId).toBe(first);
    expect(choose(picked, second)).toBe(picked);
    const fighting = combat();
    expect(choose(fighting, first)).toBe(fighting);
    expect(gameReducer(fighting, act(ACTION_TYPES.CONTINUE_ADVENTURE))).toBe(fighting);
  });

  test('繼續冒險：樓層 +1、保留生命值與金幣，重設格擋、力量、狀態與充能球，牌組全部洗回抽牌堆', () => {
    const won = victory('ironclad');
    const hurt = { ...won, player: { ...won.player, currentHealth: 40, block: 7, strength: 2, dexterity: 1, weak: 1, vulnerable: 1, blockNextTurn: 3 } };
    const next = gameReducer(hurt, act(ACTION_TYPES.CONTINUE_ADVENTURE));
    expect(next).toMatchObject({ gameState: GAME_STATE.COMBAT, floor: 2, gold: won.gold, reward: null, turn: 1, energy: 3, isPlayerTurn: true });
    expect(next.player).toMatchObject({ currentHealth: 40, block: 0, strength: 0, dexterity: 0, weak: 0, vulnerable: 0, blockNextTurn: 0 });
    expect(next.currentEnemy).toMatchObject({ difficulty: 'easy', poison: 0, strength: 0 });
    expect(next.hand.length + next.drawPile.length).toBe(won.deck.length);
    expect(next.discardPile).toHaveLength(0);
  });

  test('樓層表：第 5 層精英、第 7 與 10 層營火、第 11 層首領', () => {
    expect(FLOOR_PLAN).toHaveLength(11);
    expect(FLOOR_PLAN[4]).toBe('elite');
    expect(FLOOR_PLAN[6]).toBe('rest');
    expect(FLOOR_PLAN[9]).toBe('rest');
    expect(FLOOR_PLAN[10]).toBe('boss');
    const atFour = { ...victory(), floor: 4 };
    expect(gameReducer(atFour, act(ACTION_TYPES.CONTINUE_ADVENTURE)).currentEnemy.difficulty).toBe('elite');
  });

  test('營火回復最大生命 30%（不超過上限）並進入下一層；只在營火畫面有效', () => {
    const won = { ...victory(), floor: 6 };
    const camp = gameReducer({ ...won, player: { ...won.player, currentHealth: 30 } }, act(ACTION_TYPES.CONTINUE_ADVENTURE));
    expect(camp).toMatchObject({ gameState: GAME_STATE.REST, floor: 7, currentEnemy: null });
    expect(gameReducer(camp, act(ACTION_TYPES.PLAY_CARD, card('strike')))).toBe(camp);
    const rested = gameReducer(camp, act(ACTION_TYPES.REST));
    expect(rested).toMatchObject({ gameState: GAME_STATE.COMBAT, floor: 8 });
    expect(rested.player.currentHealth).toBe(30 + 24);
    const full = gameReducer({ ...camp, player: { ...camp.player, currentHealth: 75 } }, act(ACTION_TYPES.REST));
    expect(full.player.currentHealth).toBe(80);
  });

  test('第 10 層營火後是首領；擊敗首領進入通關，沒有選卡，之後不能繼續', () => {
    const won = { ...victory(), floor: 9 };
    const camp = gameReducer(won, act(ACTION_TYPES.CONTINUE_ADVENTURE));
    const boss = gameReducer(camp, act(ACTION_TYPES.REST));
    expect(boss.floor).toBe(11);
    expect(boss.currentEnemy).toMatchObject({ id: 'guardian', difficulty: 'boss' });
    const dying = { ...boss, currentEnemy: { ...boss.currentEnemy, currentHealth: 1, block: 0 } };
    const cleared = playOnly(dying, card('strike'));
    expect(cleared.gameState).toBe(GAME_STATE.CLEARED);
    expect(cleared.reward.cardChoices).toEqual([]);
    expect(cleared.gold).toBeGreaterThanOrEqual(won.gold + 95);
    expect(gameReducer(cleared, act(ACTION_TYPES.CONTINUE_ADVENTURE))).toBe(cleared);
  });

  test('開新局時樓層回到 1、金幣歸零', () => {
    const restarted = reduce(
      victory(),
      act(ACTION_TYPES.INIT_GAME),
      act(ACTION_TYPES.SELECT_CHARACTER, 'silent'),
      act(ACTION_TYPES.START_GAME, { seed: 5 })
    );
    expect(restarted).toMatchObject({ floor: 1, gold: 0, reward: null, seed: 5 });
  });
});
