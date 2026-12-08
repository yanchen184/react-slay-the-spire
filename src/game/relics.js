/** 三位角色的起始遺物（原作數值）。 */
export const RELICS = {
  burning_blood: { id: 'burning_blood', name: '燃燒之血', description: '戰鬥結束時回復 6 點生命。', healOnVictory: 6 },
  ring_of_the_snake: { id: 'ring_of_the_snake', name: '蛇之戒指', description: '每場戰鬥第一回合多抽 2 張牌。', firstTurnDraw: 2 },
  cracked_core: { id: 'cracked_core', name: '破裂核心', description: '每場戰鬥開始時充能 1 個閃電球。', channelOnStart: 'lightning' }
};

export const relicOf = (player) => (player?.relic ? RELICS[player.relic] : null);
