# React Slay the Spire
[![Deploy to Cloudflare](https://github.com/yanchen184/react-slay-the-spire/actions/workflows/deploy.yml/badge.svg)](https://github.com/yanchen184/react-slay-the-spire/actions/workflows/deploy.yml)

基於《殺戮尖塔》(Slay the Spire) 的卡牌遊戲，使用 React 開發。這是一個結合了卡牌構築和 Roguelike 元素的回合制戰鬥遊戲。

![桌機 1440 戰鬥畫面](docs/images/combat-desktop.png)

## 版本信息

當前版本：**v0.3.0**

### 更新日誌

- **v0.3.0**：11 層爬塔（菁英、休息處、首領）、起始遺物、敵人被動與多段攻擊、bot 自我對戰平衡（強 bot 勝率 0.53–0.60）、戰鬥畫面桌機／手機重排、結算頁「回遊戲王大廳」
- **v0.2.0**：添加卡牌雙擊功能，解決卡牌點擊反應問題
- **v0.1.0**：初始版本，基本遊戲功能

## 在線演示

🎮 [開始遊戲](https://spire.yanchen.app/)（預設用遊戲王大廳帳號；本機遊玩：https://spire.yanchen.app/#local）

## 影片

用 Playwright 錄正式站真實畫面剪成，兩支都在 [播放頁](https://html.yanchen.app/spire-videos/)：

| 影片 | 長度 | 內容 |
|------|------|------|
| [宣傳片](https://spire.yanchen.app/media/spire-promo.mp4) | 54 秒 | 大廳進場、選角、戰鬥、選卡獎勵、菁英、營火、頭目、通關 |
| [驗收片](https://spire.yanchen.app/media/spire-acceptance.mp4) | 75 秒 | 從遊戲王大廳登入，一局打到結算，疊步驟字幕 |

重錄與重剪：`SPIRE_ACCOUNTS=<帳號檔> node scripts/video/record-run.mjs <輸出目錄>` 錄一局，`node scripts/video/edit.mjs <錄影目錄> <成片目錄>` 剪出兩支 mp4。

## 遊戲介紹

在這款遊戲中，你需要:
- 選擇一個角色（鐵甲戰士、沉默獵手或故障機器人）
- 使用卡牌戰鬥並擊敗敵人
- 在戰鬥中獲得新的卡牌來強化你的牌組
- 管理資源（生命值和能量）
- 做出策略選擇，打造強大的卡牌組合

## 功能特點

- 遊戲王大廳帳號登入（戰績記在服務端）；`#local` 為本機遊玩
- 角色選擇系統，每個角色有起始遺物
- 11 層爬塔：第 5 層菁英、第 7、10 層休息處（回復 30% 生命）、第 11 層首領
- 回合制戰鬥，敵人意圖預告、敵人被動（激怒、尖刺、蜷縮、沉睡）
- 卡牌系統（攻擊牌、技能牌、能力牌）
- **雙擊卡牌使用**（避免誤觸）
- 能量管理
- 敵人 AI
- 戰鬥日誌
- 多種遊戲結果（勝利/失敗）

## 操作說明

- **選擇角色**：點擊角色卡片
- **使用卡牌**：雙擊卡牌（需要足夠的能量）
- **結束回合**：點擊「結束回合」按鈕

## 技術棧

- React.js（Vite 建置、Vitest 測試）
- JavaScript (ES6+)
- CSS3
- GitHub Actions (CI/CD)
- Cloudflare Workers（前端靜態檔＋服務端 API，同一支 Worker `spire`）

## 開發指南

### 安裝與運行

克隆倉庫：
```
git clone https://github.com/yanchen184/react-slay-the-spire.git
cd react-slay-the-spire
```

安裝依賴：
```
npm install
```

本地運行：
```
npm start
```

構建生產版本：
```
npm run build
```

部署到 Cloudflare（Worker `spire`，網域 spire.yanchen.app；需先 `npx wrangler login` 或設 `CLOUDFLARE_API_TOKEN`）：
```
npm run deploy
```

push 到 `main` 時 GitHub Actions 會跑測試與建置；repo 有 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` 兩個 secret 才會部署，沒有時只建置並留下警告。

## 項目結構

```
/src
  /components          # UI 組件
    /screens           # 主要遊戲屏幕
    /combat            # 戰鬥相關組件
  /contexts            # React 上下文和狀態管理
  /data                # 角色、卡牌、敵人數據
  /game                # 純 reducer、規則、遺物、敵人招式、種子亂數、bot 與指標
  /lobby               # 大廳帳號登入與服務端 API 呼叫
  App.js               # 應用程序主入口
  index.js             # React 入口點
/server                # Cloudflare Worker 服務端（帳號、對局、戰績）
/scripts/simulate.mjs  # bot 自我對戰統計：node scripts/simulate.mjs [每角色局數]
```

## 遊戲設計

### 角色

- **鐵甲戰士**：專注於攻擊和力量增益，擁有較高的生命值
- **沉默獵手**：專注於靈巧和毒素技能，擅長多種戰術
- **故障機器人**：使用獨特的元素球體和能量操控

### 卡牌

卡牌分為三種類型：
- **攻擊牌**：造成傷害
- **技能牌**：提供格擋、抽牌等效果
- **能力牌**：提供持續增益效果

卡牌稀有度分為：
- 基礎
- 普通
- 稀有
- 罕見

## 致謝

靈感來源於 Mega Crit Games 開發的《殺戮尖塔》(Slay the Spire)。

## 許可證

MIT License