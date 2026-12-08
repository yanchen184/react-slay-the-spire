/**
 * Card data for the game
 * Cards are divided into three types: Attack, Skill, and Power
 */
export const cardsData = [
  // 基礎牌 - 共用
  {
    id: 'strike',
    name: '打擊',
    type: 'attack',
    rarity: 'basic',
    energy: 1,
    value: 6,
    description: '造成 6 點傷害。',
    image: '/assets/cards/strike.png',
    target: 'enemy'
  },
  {
    id: 'defend',
    name: '防禦',
    type: 'skill',
    rarity: 'basic',
    energy: 1,
    value: 5,
    description: '獲得 5 點格擋。',
    image: '/assets/cards/defend.png',
    target: 'self',
    effect: 'block'
  },
  
  // 鐵甲戰士牌
  {
    id: 'bash',
    name: '重擊',
    type: 'attack',
    rarity: 'basic',
    energy: 2,
    value: 8,
    description: '造成 8 點傷害。給予目標 2 層易傷。',
    image: '/assets/cards/bash.png',
    target: 'enemy',
    effect: 'vulnerable',
    effectValue: 2
  },
  {
    id: 'anger',
    character: 'ironclad',
    name: '憤怒',
    type: 'attack',
    rarity: 'common',
    energy: 0,
    value: 6,
    description: '造成 6 點傷害。將該牌的一張複製加入你的棄牌堆。',
    image: '/assets/cards/anger.png',
    target: 'enemy',
    effect: 'copy'
  },
  {
    id: 'bodyslam',
    character: 'ironclad',
    name: '肉體撞擊',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 0,
    description: '造成等同於你當前格擋值的傷害。',
    image: '/assets/cards/bodyslam.png',
    target: 'enemy',
    effect: 'dynamic',
    dynamicStat: 'block'
  },
  {
    id: 'inflame',
    character: 'ironclad',
    name: '燃燒',
    type: 'power',
    rarity: 'uncommon',
    energy: 1,
    description: '獲得 2 點力量。',
    image: '/assets/cards/inflame.png',
    target: 'self',
    effect: 'strength',
    effectValue: 2
  },
  
  {
    id: 'twinstrike',
    character: 'ironclad',
    name: '雙重打擊',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 5,
    hits: 2,
    description: '造成 5 點傷害 2 次。',
    target: 'enemy'
  },
  {
    id: 'ironwave',
    character: 'ironclad',
    name: '鐵斬波',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 5,
    block: 5,
    description: '獲得 5 點格擋。造成 5 點傷害。',
    target: 'enemy'
  },
  {
    id: 'clothesline',
    character: 'ironclad',
    name: '金臂勾',
    type: 'attack',
    rarity: 'common',
    energy: 2,
    value: 12,
    description: '造成 12 點傷害。給予目標 2 層虛弱。',
    target: 'enemy',
    effect: 'weak',
    effectValue: 2
  },

  {
    id: 'shrugitoff',
    character: 'ironclad',
    name: '聳肩無視',
    type: 'skill',
    rarity: 'common',
    energy: 1,
    value: 8,
    description: '獲得 8 點格擋。',
    target: 'self',
    effect: 'block'
  },

  // 沉默獵手牌
  {
    id: 'neutralize',
    name: '制敵',
    type: 'attack',
    rarity: 'basic',
    energy: 0,
    value: 3,
    description: '造成 3 點傷害。給予目標 1 層虛弱。',
    image: '/assets/cards/neutralize.png',
    target: 'enemy',
    effect: 'weak',
    effectValue: 1
  },
  {
    id: 'poisonedstab',
    character: 'silent',
    name: '帶毒匕首',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 6,
    description: '造成 6 點傷害。給予目標 3 層中毒。',
    image: '/assets/cards/poisonedstab.png',
    target: 'enemy',
    effect: 'poison',
    effectValue: 3
  },
  {
    id: 'dodge',
    character: 'silent',
    name: '翻滾閃避',
    type: 'skill',
    rarity: 'common',
    energy: 1,
    value: 4,
    description: '獲得 4 點格擋。下回合再獲得 4 點格擋。',
    image: '/assets/cards/dodge.png',
    target: 'self',
    effect: 'block',
    secondaryEffect: 'blockNextTurn',
    secondaryValue: 4
  },
  
  {
    id: 'survivor',
    name: '生存者',
    type: 'skill',
    rarity: 'basic',
    energy: 1,
    value: 8,
    description: '獲得 8 點格擋。',
    target: 'self',
    effect: 'block'
  },
  {
    id: 'suckerpunch',
    character: 'silent',
    name: '偷襲',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 7,
    description: '造成 7 點傷害。給予目標 1 層虛弱。',
    target: 'enemy',
    effect: 'weak',
    effectValue: 1
  },
  {
    id: 'deadlypoison',
    character: 'silent',
    name: '致命毒藥',
    type: 'skill',
    rarity: 'common',
    energy: 1,
    description: '給予目標 5 層中毒。',
    target: 'enemy',
    effect: 'poison',
    effectValue: 5
  },
  {
    id: 'footwork',
    character: 'silent',
    name: '步法',
    type: 'power',
    rarity: 'uncommon',
    energy: 1,
    description: '獲得 2 點敏捷。',
    target: 'self',
    effect: 'dexterity',
    effectValue: 2
  },

  {
    id: 'slice',
    character: 'silent',
    name: '切割',
    type: 'attack',
    rarity: 'common',
    energy: 0,
    value: 6,
    description: '造成 6 點傷害。',
    target: 'enemy'
  },
  {
    id: 'daggerthrow',
    character: 'silent',
    name: '飛刀',
    type: 'attack',
    rarity: 'common',
    energy: 1,
    value: 9,
    description: '造成 9 點傷害。',
    target: 'enemy'
  },

  // 故障機器人牌
  {
    id: 'zap',
    name: '電擊',
    type: 'skill',
    rarity: 'basic',
    energy: 1,
    description: '生成 1 個閃電球。',
    image: '/assets/cards/zap.png',
    target: 'self',
    effect: 'channel',
    effectValue: 'lightning'
  },
  {
    id: 'dualcast',
    name: '二重施法',
    type: 'skill',
    rarity: 'basic',
    energy: 1,
    description: '釋放你最右側的充能球 2 次。',
    image: '/assets/cards/dualcast.png',
    target: 'self',
    effect: 'evoke',
    effectValue: 2
  },
  {
    id: 'ballLightning',
    character: 'defect',
    name: '球形閃電',
    type: 'attack',
    rarity: 'uncommon',
    energy: 1,
    value: 7,
    description: '造成 7 點傷害。生成 1 個閃電球。',
    image: '/assets/cards/balllightning.png',
    target: 'enemy',
    effect: 'channel',
    effectValue: 'lightning'
  },

  {
    id: 'beamcell',
    character: 'defect',
    name: '光束射線',
    type: 'attack',
    rarity: 'common',
    energy: 0,
    value: 3,
    description: '造成 3 點傷害。給予目標 1 層易傷。',
    target: 'enemy',
    effect: 'vulnerable',
    effectValue: 1
  },
  {
    id: 'leap',
    character: 'defect',
    name: '跳躍',
    type: 'skill',
    rarity: 'common',
    energy: 1,
    value: 9,
    description: '獲得 9 點格擋。',
    target: 'self',
    effect: 'block'
  },

  // 狀態牌：由敵人塞進牌堆，戰鬥結束後消失
  {
    id: 'slimed',
    name: '黏液',
    type: 'status',
    rarity: 'special',
    energy: 1,
    description: '消耗。',
    target: 'self',
    exhaust: true
  }
];

// 卡牌稀有度映射
export const CARD_RARITY = {
  basic: '基礎',
  common: '普通',
  uncommon: '稀有',
  rare: '罕見',
  special: '特殊'
};

// 卡牌類型映射
export const CARD_TYPE = {
  attack: '攻擊',
  skill: '技能',
  power: '能力',
  status: '狀態'
};
