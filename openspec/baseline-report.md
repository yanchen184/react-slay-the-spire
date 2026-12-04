# 殺戮尖塔現況基線

初次基線以 `f5165df` 建立；2026-12-05 修正乾淨安裝、重開白屏、多抽牌、易傷虛弱與手機過寬後重新驗證，同日再修格擋清除與充能球。

**查過的位置都沒有可用的線上版。本機可以玩完一場戰鬥並重新開始，但沒有後續關卡。**

## 來源與部署

| 項目 | 結果 |
|---|---|
| 歸屬 | `yanchen184/react-slay-the-spire`，尊上帳號下的私有 repo |
| 線上網址 | `https://yanchen184.github.io/react-slay-the-spire/` 回 404，GitHub Pages API 也回 404 |
| 最後部署紀錄 | 2025-04-07，`gh-pages` 的 `07b6ea5`，訊息標示來自 `f5165df` |
| 部署內容 | source map 裡的 18 個原始檔與 `f5165df` 完全相同 |
| 後端與資料庫 | 沒有 |

其他查過的位置：

- 404：`html.yanchen.app` 的 `/slay-the-spire/`、`/react-slay-the-spire/`、`/spire/`、`/sts/`，以及 `react-slay-the-spire` 的 `vercel.app`、`netlify.app`、`web.app`、`firebaseapp.com`。
- 連不上：`react-slay-the-spire.pages.dev`，以及 `yanchen.app` 的 `spire`、`slay-the-spire`、`sts` 子網域。

無法確認：是否另有未列出的部署位置；Actions 沒有任何執行紀錄的原因。

## 規則與版本差異

原作是 Mega Crit 的 Slay the Spire（[Steam](https://store.steampowered.com/app/646570/)，2019 年）。沒有找到官方規則文件，以下對照[社群 wiki](https://slay-the-spire.fandom.com/)：

| 項目 | 原作 | 本專案 |
|---|---|---|
| 格擋 | 通常在自己回合開始時移除 | 自己回合開始時移除（2026-12-05 修正前一直累積） |
| 易傷／虛弱 | 多受 50%／少造成 25% 攻擊傷害 | 相同（2026-12-05 修正前沒有效果） |
| 充能球 | 4 種球；故障機器人 3 槽 | 只有閃電球，3 槽（2026-12-05 修正前沒有效果） |
| 沉默獵手起始牌 | 12 張 | 11 張，少一張 Survivor |
| 守護者血量 | 240 | 220 |
| 蝨虫血量 | 10～17 | 44 |
| 角色 | 四個，各有起始遺物 | 三個，沒有遺物 |

顎蟲、邪教徒、哥布林頭目、Lagavulin、六火亡靈與史萊姆王的血量在原作範圍內。

本專案也沒有地圖、商店、藥水與牌組成長。README 寫可以獲得新卡牌，實際上沒有。

| 版本 | 狀態 |
|---|---|
| 本專案 v0.2.0 | 目前 `main`，也是最後部署的版本 |
| 本專案 v0.1.0 | README 有記載，沒有另外測試 |
| [Slay the Spire 2](https://store.steampowered.com/app/2868840/)（2026 年） | 晚於本專案；規則差異沒有比對 |

以名稱篩選尊上帳號下的 repo，只找到這一個殺戮尖塔。

其他文件問題：README 寫 MIT，但沒有 LICENSE；列出的 `/utils` 不存在；`index.html` 與 `manifest.json` 引用的圖示檔不在 repo。

## 驗證結果

| 檢查 | 結果 |
|---|---|
| OpenSpec 嚴格驗證 | ✅ 3 份通過 |
| 自動測試 | ✅ 60 條通過，其中 3 條重現仍未修的缺口（COMBAT-G6、FLOW-G3、FLOW-G4） |
| 新測試能抓到舊錯誤 | ✅ 換回舊的 `GameContext.js` 後 COMBAT-8、COMBAT-9、FLOW-5、FLOW-6 失敗；換回舊的 reducer、角色資料與玩家狀態元件後 14 條失敗（COMBAT-10～13 與格擋、充能球單元測試） |
| 乾淨安裝：刪 `node_modules` 後 `npm ci` | ✅ 安裝到 TypeScript 4.9.5 |
| 建置 `CI=true npm run build` | ✅ 成功，沒有警告 |
| Chromium 375px：鐵甲戰士打到勝利 | ✅ 每回合手牌最多 5 張，重擊後顯示易傷，敵人回合強按結束回合無效 |
| Chromium 375px：靜默獵手打到失敗 | ✅ 制敵後意圖 11→8，實際扣 8 血，虛弱於敵人回合後消失 |
| Chromium：失敗後立刻重新開始 | ✅ 回到選角，新局 5 張手牌、滿血，沒有 console 錯誤 |
| Chromium 正式建置檔：320～1440px 七種寬度各打完一場並繼續 | ✅ 沒有橫向捲動，手牌最多 5 張，沒有 console 錯誤；桌面保留扇形手牌與原本的畫面寬度上限 |
| Chromium 375px 正式建置檔：故障機器人電擊＋二重施法 | ✅ 拉格烏林 110→94；閃電球出現在最右側後消失，能量 1/3 |
| Chromium 375px：閃電球被動 | ✅ 邪教徒與蝨虫各連續 3 回合，每次結束回合扣 3 血，球留在槽位 |
| Chromium 375px：格擋清除 | ✅ 玩家 5 點格擋在敵人防禦後仍是 5，下一回合開始歸零；敵人 7 點格擋保留到玩家回合；哥布林頭目的 6 點格擋在它下次行動前歸零 |
| Chromium 375px：電擊連打 | ⚠️ 1 次雙擊後沒有充能，之後 20 次重測都生效；原因未查明 |
| `npm audit --omit=dev` | ❌ 未處理；弱點來自建置工具 `react-scripts` 的依賴 |

Chromium 測了本機開發伺服器與 `npm run build` 的正式建置檔。

名稱含「缺口」的測試斷言目前的錯誤行為；通過代表錯誤仍在，修正後要改寫。完整缺口在各份 spec。

## 重跑

在 Git Bash 執行：

```bash
npm ci
CI=true npm test -- --watchAll=false
CI=true npm run build
npx -y @fission-ai/openspec@2.3.0 validate --specs --strict --no-interactive
```

`.gitignore` 已排除 `node_modules/` 與 `build/`。

## 安全操作

- 遊戲不連後端，測試與本機遊玩都不會寫入正式資料。
- `npm run deploy` 會發佈到 `gh-pages`。
- push 到 `main` 會觸發部署流程並發佈。pull request 只跑 `.github/workflows/ci.yml`，不發佈。

本次未附資料庫截圖，原因：本專案沒有資料庫。

## 跨遊戲教訓

| 原則 | 本專案證據 | 其他遊戲 |
|---|---|---|
| 有部署紀錄不等於網站可用，要打開看 | 有部署紀錄，網址 404 | 永恆山谷、情書、記憶翻牌、詐賭巫師、西洋棋、黑白棋、自走棋 |
| 換回合只由一處負責，換局時取消舊計時器 | 殘留計時器造成多抽牌與整頁空白 | 黑白棋 |
| 畫面寫了不代表有作用，要驗結果 | 易傷、虛弱、充能球與勝利獎勵原本都沒有效果；前三項已修 | 情書、永恆山谷、詐賭巫師 |
| 從玩家入口測到終局，也要測終局後的下一步 | 能正常結算，重新開始才當掉 | 記憶翻牌、西洋棋、黑白棋、自走棋（測到終局） |
| 提交鎖檔，固定套件版本 | 全新安裝取得不相容的 TypeScript | 黑白棋、自走棋 |

## 未驗

- GitHub Actions 上的 Node 18 安裝、建置與部署；本機使用 Node 24。
- Chrome 以外的瀏覽器與實體手機。
- 卡牌的原作數值與稀有度譯名。
- 各份 spec 列為「讀碼得出、未實測」的項目。

## 待決

1. 是否修復並重新上線；私有 repo 能否使用 GitHub Pages 需先確認。
2. 是否補上連續關卡與獎勵，或維持單場戰鬥並修改文件。勝利畫面的金幣與新卡牌是寫死的文字，state 沒有金幣、選卡與樓層；要發什麼獎勵、下一關怎麼選敵人沒有規格，需先決定。
