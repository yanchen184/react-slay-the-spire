# game-flow Specification

## Purpose

定義玩家從選角、戰鬥到勝敗結算的流程與操作方式，並列出會讓流程出錯或無法繼續的操作，供修正前後對照。

## Requirements

### Requirement: 選角與開始
系統 SHALL 在玩家選擇角色後才允許開始冒險。

#### Scenario: 尚未選角（FLOW-1）
- **WHEN** 玩家還沒選擇角色
- **THEN** 「開始冒險」不能按

### Requirement: 勝敗
系統 SHALL 在敵人血量歸零時顯示勝利，在玩家血量歸零時顯示失敗。

#### Scenario: 勝利（FLOW-2）
- **WHEN** 玩家把敵人的血量打到 0
- **THEN** 顯示勝利畫面與敵人名稱

#### Scenario: 失敗後重新開始（FLOW-3）
- **WHEN** 玩家血量歸零，等待 500ms 後按「重新開始」
- **THEN** 回到選角畫面，需要重新選擇角色

### Requirement: 雙擊出牌
系統 SHALL 只在兩次點擊間隔小於 300ms 時出牌。

#### Scenario: 點擊間隔（FLOW-4）
- **WHEN** 玩家以 300ms 間隔點擊同一張牌兩次
- **THEN** 不會出牌
- **AND** 間隔 299ms 時會出牌

### Requirement: 缺口：換回合的計時器沒有取消
系統目前 SHALL 讓前一輪的計時器繼續執行，即使玩家已結束下一回合或重新開始。

#### Scenario: 連續結束回合（FLOW-G1）
- **WHEN** 敵人行動後 500ms 內，玩家再次結束回合
- **THEN** 下一個玩家回合有 10 張手牌

#### Scenario: 失敗後立刻重新開始（FLOW-G2）
- **WHEN** 玩家失敗後 500ms 內按「重新開始」，且殘留計時器抽到攻擊意圖
- **THEN** 整個畫面變空白

### Requirement: 缺口：勝利後沒有後續進度
系統目前 SHALL 在勝利後顯示獎勵，但不發放獎勵，也不保留進度。

#### Scenario: 繼續冒險（FLOW-G3）
- **WHEN** 玩家勝利後按「繼續冒險」
- **THEN** 回到選角畫面，沒有取得金幣或卡牌

### Requirement: 缺口：第一場可能遇到 BOSS
系統目前 SHALL 從全部 9 個敵人隨機選一個，不分難度。

#### Scenario: 第一場是 BOSS（FLOW-G4）
- **WHEN** 隨機結果選到六火亡靈
- **THEN** 玩家以起始牌組對戰 250 血的 BOSS

### Requirement: 缺口：手機版面超出畫面
系統目前 SHALL 在 375px 寬度下顯示約 530px 寬的戰鬥畫面。

#### Scenario: 手機戰鬥（FLOW-G5）
- **WHEN** 玩家以 375px 寬度進入戰鬥
- **THEN** 需要橫向捲動才能看到全部手牌與「結束回合」

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| FLOW-1～4 | `src/__tests__/game.test.js` | ✅ 通過 |
| FLOW-2、FLOW-3 | Chrome 實際玩到勝利與失敗 | ✅ 通過 |
| FLOW-G1～G4 | `src/__tests__/game.test.js` | ❌ 缺口已重現 |
| FLOW-G1、FLOW-G2 | Chrome 重現；FLOW-G2 固定亂數為攻擊 | ❌ 缺口已重現 |
| FLOW-G5 | Chrome 模擬 375px 手機 | ❌ 缺口已重現 |

讀碼得出、未實測：

- 每次抽到攻擊意圖的機率是 1/3，所以 FLOW-G2 不是每次都會當掉。
- 卡牌與角色都是 `div`，沒有鍵盤操作。
