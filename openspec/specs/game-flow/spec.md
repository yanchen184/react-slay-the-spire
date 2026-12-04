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
系統 SHALL 只在兩次點擊間隔小於 300ms 時出牌，包含兩次點擊落在同一毫秒。

#### Scenario: 點擊間隔（FLOW-4）
- **WHEN** 玩家以 300ms 間隔點擊同一張牌兩次
- **THEN** 不會出牌
- **AND** 間隔 299ms 時會出牌
- **AND** 兩次點擊落在同一毫秒時會出牌

### Requirement: 換回合
系統 SHALL 只在玩家回合接受結束回合；敵人行動後維持敵人回合，直到新意圖、補滿能量與抽 5 張牌一次完成才回到玩家回合。重新開始、開新局與卸載時 SHALL 取消尚未執行的換回合計時器。

#### Scenario: 敵人行動後馬上再按結束回合（FLOW-5）
- **WHEN** 敵人行動完、玩家回合開始前，玩家按「結束回合」
- **THEN** 按鈕維持停用，下一個玩家回合剛好 5 張手牌

#### Scenario: 失敗後立刻重新開始（FLOW-6）
- **WHEN** 玩家失敗後馬上按「重新開始」，再選角開新局
- **THEN** 畫面維持選角畫面，沒有錯誤
- **AND** 新局是玩家回合、5 張手牌、角色滿血

### Requirement: 缺口：勝利後沒有後續進度
系統目前 SHALL 在勝利後顯示獎勵，但不發放獎勵，也不保留進度。

#### Scenario: 繼續冒險（FLOW-G3）
- **WHEN** 玩家勝利後按「繼續冒險」
- **THEN** 回到選角畫面，沒有取得金幣或卡牌

### Requirement: 第一場敵人
系統 SHALL 只從難度為普通（`easy`）的敵人中隨機挑選第一場戰鬥的敵人。

#### Scenario: 第一場敵人（FLOW-8）
- **WHEN** 開局的隨機值是 0 到 0.999 之間任一值
- **THEN** 敵人是顎蟲、邪教徒、蝨虫或黏液之一，不顯示「精英」或「BOSS」

### Requirement: 手機版面
系統 SHALL 在 320px 以上的寬度顯示戰鬥畫面而不需要橫向捲動；480px 以下手牌改為換行排列，不旋轉、不重疊。

#### Scenario: 手機戰鬥（FLOW-7）
- **WHEN** 玩家以 375px 寬度進入戰鬥
- **THEN** 頁面寬度等於視窗寬度，所有手牌與「結束回合」都在畫面內

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| FLOW-1～6、FLOW-8 | `src/__tests__/game.test.js` | ✅ 通過 |
| 回合守門與失敗後忽略殘留 action | `src/game/__tests__/reducer.test.js` | ✅ 通過 |
| FLOW-2、FLOW-3、FLOW-5、FLOW-6 | Chromium 375px 實際打到勝利、打到失敗後馬上重開再開新局；每回合手牌最多 5 張，沒有 console 錯誤 | ✅ 通過 |
| FLOW-7 | Chromium 以正式建置檔量測 320、375、414、768、1024、1280、1440px：開始、戰鬥、結算畫面都沒有橫向捲動；1024px 以上開始畫面維持 1000px、結算畫面維持 600px | ✅ 通過 |
| 開局隨機值 0、0.3、0.6、0.999 都選到普通敵人 | `src/game/__tests__/reducer.test.js` | ✅ 通過 |
| FLOW-4 同一毫秒雙擊 | Chromium 375px 正式建置檔：修正前 40 次雙擊 4 次沒出牌，修正後全部出牌，見 `openspec/baseline-report.md` | ✅ 通過 |
| FLOW-8 | Chromium 375px 正式建置檔連開多局，見 `openspec/baseline-report.md` | ✅ 通過 |
| FLOW-G3 | `src/__tests__/game.test.js` | ❌ 缺口已重現 |

讀碼得出、未實測：

- FLOW-G3：`src/components/screens/VictoryScreen.js` 把「25 金幣」「獲得新卡牌」寫死在畫面，「繼續冒險」呼叫 `restartGame` 回到選角；state 沒有金幣、獎勵選卡、地圖或樓層欄位。要發哪些獎勵、下一關怎麼選敵人，現有規格與程式都沒有定義，所以維持缺口不實作。
- 精英與 BOSS 只存在 `src/data/enemies.js` 的 `enemiesData`，沒有任何程式路徑會選到它們；目前沒有下一關（FLOW-G3）。
- FLOW-7 沒有自動測試；jsdom 不計算版面。
- 卡牌與角色都是 `div`，沒有鍵盤操作。
