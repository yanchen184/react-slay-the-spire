/**
 * 敵人資料。生命值區間與招式數值取自原作第一幕、進階 0（Ascension 0）。
 * 招式選擇邏輯在 src/game/enemyMoves.js。與原作的差異列在 openspec/baseline-report.md。
 */
export const enemiesData = [
  {
    id: 'jaw_worm',
    name: '顎蟲',
    description: '通過拱動顎部來恐嚇獵物。',
    hp: [40, 44],
    image: '/assets/enemies/jaw_worm.png',
    difficulty: 'easy'
  },
  {
    id: 'cultist',
    name: '邪教徒',
    description: '崇拜古老存在的狂熱信徒。',
    hp: [48, 54],
    image: '/assets/enemies/cultist.png',
    difficulty: 'easy'
  },
  {
    id: 'louse',
    name: '紅蝨蟲',
    description: '受到攻擊時會蜷起身子保護自己。',
    hp: [20, 30],
    image: '/assets/enemies/louse.png',
    difficulty: 'easy'
  },
  {
    id: 'acid_slime',
    name: '酸液史萊姆',
    description: '噴出的黏液會塞進你的牌組。',
    hp: [38, 46],
    image: '/assets/enemies/slime.png',
    difficulty: 'easy'
  },
  {
    id: 'gremlin_nob',
    name: '地精大塊頭',
    description: '討厭技能牌。你每用一張技能，它就更憤怒。',
    hp: [82, 86],
    image: '/assets/enemies/gremlin_nob.png',
    difficulty: 'elite'
  },
  {
    id: 'lagavulin',
    name: '樂加維林',
    description: '沉睡的甲殼怪。被打到或睡滿三回合就會醒來。',
    hp: [109, 111],
    image: '/assets/enemies/lagavulin.png',
    difficulty: 'elite'
  },
  {
    id: 'guardian',
    name: '守護者',
    description: '古老的守衛機器。受到足夠傷害會切換防禦形態並長出尖刺。',
    hp: [240, 240],
    image: '/assets/enemies/guardian.png',
    difficulty: 'boss'
  }
];

export const enemiesByDifficulty = (difficulty) => enemiesData.filter((enemy) => enemy.difficulty === difficulty);

export const ENEMY_DIFFICULTY = {
  easy: '普通',
  elite: '精英',
  boss: '首領'
};
