# combat Specification

## Purpose

定義目前版本的戰鬥規則，包含開局、出牌、格擋與回合，並列出與卡牌文字或原作規則不符的行為，供修正前後對照。

## Requirements

### Requirement: 開局
系統 SHALL 依角色給予血量與起始牌組，並以 3 點能量、5 張手牌開始戰鬥。

#### Scenario: 三個角色開局（COMBAT-1）
- **WHEN** 玩家選擇角色並開始冒險
- **THEN** 鐵甲戰士、沉默獵手、故障機器人的血量分別是 80、70、75
- **AND** 能量是 3，手牌是 5 張

### Requirement: 出牌
系統 SHALL 在能量足夠時扣除能量、套用傷害或格擋，並把牌移到棄牌堆。

#### Scenario: 打出打擊（COMBAT-2）
- **WHEN** 玩家對沒有格擋的敵人打出打擊
- **THEN** 敵人扣 6 點血，能量扣 1，手牌少 1 張

#### Scenario: 能量不足（COMBAT-3）
- **WHEN** 能量低於卡牌費用
- **THEN** 該牌不能打出

### Requirement: 格擋
系統 SHALL 先用格擋吸收攻擊，剩餘傷害才扣血。

#### Scenario: 玩家有格擋（COMBAT-4）
- **WHEN** 玩家有 5 點格擋，敵人攻擊 8 點
- **THEN** 玩家扣 3 點血，格擋歸零

#### Scenario: 敵人有格擋（COMBAT-5）
- **WHEN** 敵人有 7 點格擋，玩家造成 8 點傷害
- **THEN** 敵人扣 1 點血，格擋歸零

### Requirement: 回合
系統 SHALL 在玩家結束回合後棄掉手牌並讓敵人行動，再補滿能量並抽 5 張牌。

#### Scenario: 換回玩家（COMBAT-6）
- **WHEN** 玩家結束回合，敵人行動完畢
- **THEN** 回到玩家回合，能量是 3，手牌是 5 張

#### Scenario: 抽牌堆用完（COMBAT-7）
- **WHEN** 抽牌堆沒有牌，棄牌堆還有牌
- **THEN** 棄牌堆洗回抽牌堆，玩家仍抽到 5 張

### Requirement: 缺口：格擋不會清除
系統目前 SHALL 把未用完的格擋保留到後續回合，玩家與敵人都一樣。

#### Scenario: 玩家的格擋（COMBAT-G1）
- **WHEN** 玩家剩下 7 點格擋，並再過一個回合
- **THEN** 格擋仍是 7

#### Scenario: 敵人的格擋（COMBAT-G2）
- **WHEN** 敵人連續兩回合各獲得 7 點格擋
- **THEN** 敵人的格擋是 14

### Requirement: 缺口：卡牌與增益的附加效果無效
系統目前 SHALL 只處理傷害與格擋，不處理其他效果。

#### Scenario: 易傷（COMBAT-G3）
- **WHEN** 玩家打出重擊後，再打出打擊
- **THEN** 打擊仍只造成 6 點傷害

#### Scenario: 虛弱（COMBAT-G4）
- **WHEN** 玩家打出制敵後，敵人攻擊 8 點
- **THEN** 玩家仍扣 8 點血

#### Scenario: 充能球（COMBAT-G5）
- **WHEN** 玩家打出電擊與二重施法
- **THEN** 只扣除 2 點能量，敵人與玩家的狀態不變

#### Scenario: 敵人增益（COMBAT-G6）
- **WHEN** 敵人使用增益
- **THEN** 下一次攻擊值不會提高

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| COMBAT-1～7 | `src/__tests__/game.test.js` | ✅ 通過 |
| COMBAT-G1～G6 | 同上 | ❌ 缺口已重現 |

讀碼得出、未實測：

- 敵人從攻擊、防禦、增益隨機選一種，不使用資料裡的 `actions`。
- 憤怒、肉體撞擊、帶毒匕首、閃躲、球形閃電與能力牌不在任何起始牌組，玩家拿不到。
