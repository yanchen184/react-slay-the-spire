import { ACTION_TYPES, GAME_STATE, gameReducer, initialState } from '../reducer';

const reduce = (state, ...actions) => actions.reduce(gameReducer, state);

const combat = (character = 'ironclad') => {
  jest.spyOn(Math, 'random').mockReturnValue(0.9);
  return reduce(
    initialState,
    { type: ACTION_TYPES.SELECT_CHARACTER, payload: character },
    { type: ACTION_TYPES.START_GAME }
  );
};

afterEach(() => jest.restoreAllMocks());

describe('在戰鬥以外收到戰鬥 action 時維持原狀態', () => {
  test.each([
    ACTION_TYPES.END_TURN,
    ACTION_TYPES.ENEMY_ACTION,
    ACTION_TYPES.START_PLAYER_TURN,
    ACTION_TYPES.PLAY_CARD,
  ])('%s 在初始狀態不拋錯', (type) => {
    expect(gameReducer(initialState, { type, payload: undefined })).toBe(initialState);
  });

  test('START_GAME 未選角色時不開始', () => {
    expect(gameReducer(initialState, { type: ACTION_TYPES.START_GAME })).toBe(initialState);
  });
});

describe('回合流程', () => {
  test('ENEMY_ACTION 後仍是敵人回合；START_PLAYER_TURN 才補能量、抽 5 張、進下一回合', () => {
    const afterEnemy = reduce(combat(), { type: ACTION_TYPES.END_TURN }, { type: ACTION_TYPES.ENEMY_ACTION });
    expect(afterEnemy.isPlayerTurn).toBe(false);
    expect(afterEnemy.hand).toHaveLength(0);
    expect(afterEnemy.turn).toBe(1);

    const next = gameReducer(afterEnemy, { type: ACTION_TYPES.START_PLAYER_TURN });
    expect(next.isPlayerTurn).toBe(true);
    expect(next.hand).toHaveLength(5);
    expect(next.energy).toBe(3);
    expect(next.turn).toBe(2);
  });

  test('玩家回合中重複的 START_PLAYER_TURN 與 ENEMY_ACTION 被忽略', () => {
    const state = combat();
    expect(gameReducer(state, { type: ACTION_TYPES.START_PLAYER_TURN })).toBe(state);
    expect(gameReducer(state, { type: ACTION_TYPES.ENEMY_ACTION })).toBe(state);
  });

  test('敵人回合中 END_TURN 與 PLAY_CARD 被忽略', () => {
    const state = combat();
    const card = state.hand[0];
    const enemyTurn = gameReducer(state, { type: ACTION_TYPES.END_TURN });
    expect(gameReducer(enemyTurn, { type: ACTION_TYPES.END_TURN })).toBe(enemyTurn);
    expect(gameReducer(enemyTurn, { type: ACTION_TYPES.PLAY_CARD, payload: card })).toBe(enemyTurn);
  });

  test('不在手牌裡的卡與能量不足的卡不能打出', () => {
    const state = combat();
    const card = state.hand.find((c) => c.id === 'bash');
    expect(gameReducer(state, { type: ACTION_TYPES.PLAY_CARD, payload: { ...card, instanceId: 'x' } })).toBe(state);
    const broke = { ...state, energy: 1 };
    expect(gameReducer(broke, { type: ACTION_TYPES.PLAY_CARD, payload: card })).toBe(broke);
  });

  test('擊殺敵人時進入勝利並記錄', () => {
    const state = combat();
    const weak = { ...state, currentEnemy: { ...state.currentEnemy, currentHealth: 5, block: 0 } };
    const strike = weak.hand.find((c) => c.type === 'attack');
    const won = gameReducer(weak, { type: ACTION_TYPES.PLAY_CARD, payload: strike });
    expect(won.gameState).toBe(GAME_STATE.VICTORY);
    expect(won.combatLog[0].message).toMatch(/戰鬥勝利/);
  });

  test('玩家血量歸零後進入失敗，之後的 START_PLAYER_TURN 被忽略', () => {
    const state = combat();
    const dying = {
      ...state,
      player: { ...state.player, currentHealth: 1 },
      currentEnemy: { ...state.currentEnemy, intent: { type: 'attack', value: 5 } },
    };
    const lost = reduce(dying, { type: ACTION_TYPES.END_TURN }, { type: ACTION_TYPES.ENEMY_ACTION });
    expect(lost.gameState).toBe(GAME_STATE.GAME_OVER);
    expect(gameReducer(lost, { type: ACTION_TYPES.START_PLAYER_TURN })).toBe(lost);
  });

  test('START_PLAYER_TURN 清除玩家格擋；ENEMY_ACTION 先清除敵人格擋再行動', () => {
    const state = combat();
    const blocked = {
      ...state,
      player: { ...state.player, block: 9 },
      currentEnemy: { ...state.currentEnemy, block: 6, intent: { type: 'defend', value: 5 } },
    };
    const afterEnemy = reduce(blocked, { type: ACTION_TYPES.END_TURN }, { type: ACTION_TYPES.ENEMY_ACTION });
    expect(afterEnemy.currentEnemy.block).toBe(5);
    expect(afterEnemy.player.block).toBe(9);
    expect(gameReducer(afterEnemy, { type: ACTION_TYPES.START_PLAYER_TURN }).player.block).toBe(0);
  });
});

describe('敵人增益與首場敵人', () => {
  test('增益讓敵人獲得 2 點力量並累加，攻擊傷害隨之提高', () => {
    const state = combat();
    const buffing = { ...state, currentEnemy: { ...state.currentEnemy, strength: 2, intent: { type: 'buff', value: 0 } } };
    const buffed = reduce(buffing, { type: ACTION_TYPES.END_TURN }, { type: ACTION_TYPES.ENEMY_ACTION });
    expect(buffed.currentEnemy.strength).toBe(4);
    expect(buffed.combatLog[0].message).toBe('敵人獲得 2 點力量');

    const attacking = { ...buffed, currentEnemy: { ...buffed.currentEnemy, intent: { type: 'attack', value: 8 } } };
    const hit = gameReducer(attacking, { type: ACTION_TYPES.ENEMY_ACTION });
    expect(hit.player.currentHealth).toBe(buffed.player.currentHealth - 12);
  });

  test.each([0, 0.3, 0.6, 0.999])('開局亂數 %f 都選到普通敵人且力量為 0', (pick) => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(pick).mockReturnValue(0.9);
    const state = reduce(
      initialState,
      { type: ACTION_TYPES.SELECT_CHARACTER, payload: 'ironclad' },
      { type: ACTION_TYPES.START_GAME }
    );
    expect(state.currentEnemy).toMatchObject({ difficulty: 'easy', strength: 0 });
  });
});

describe('充能球', () => {
  test('故障機器人有 3 個充能球槽，其他角色沒有', () => {
    expect(combat('defect').player).toMatchObject({ orbSlots: 3, orbs: [] });
    expect(combat('ironclad').player).toMatchObject({ orbSlots: 0, orbs: [] });
  });

  test('閃電球被動在 END_TURN 擊殺敵人時進入勝利，之後的 ENEMY_ACTION 被忽略', () => {
    const state = combat('defect');
    const dying = {
      ...state,
      player: { ...state.player, orbs: ['lightning'] },
      currentEnemy: { ...state.currentEnemy, currentHealth: 3, block: 0 },
    };
    const won = gameReducer(dying, { type: ACTION_TYPES.END_TURN });
    expect(won.gameState).toBe(GAME_STATE.VICTORY);
    expect(won.currentEnemy.currentHealth).toBe(0);
    expect(won.combatLog[0].message).toMatch(/戰鬥勝利/);
    expect(gameReducer(won, { type: ACTION_TYPES.ENEMY_ACTION })).toBe(won);
  });

  test('球形閃電造成傷害並充能閃電球', () => {
    const state = combat('defect');
    const card = { id: 'ballLightning', name: '球形閃電', type: 'attack', energy: 1, value: 7, effect: 'channel', effectValue: 'lightning', instanceId: 'bl' };
    const next = gameReducer({ ...state, hand: [card] }, { type: ACTION_TYPES.PLAY_CARD, payload: card });
    expect(next.currentEnemy.currentHealth).toBe(state.currentEnemy.currentHealth - 7);
    expect(next.player.orbs).toEqual(['lightning']);
  });
});
