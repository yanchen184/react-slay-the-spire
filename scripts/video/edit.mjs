/**
 * 把 record-run.mjs 錄到的 lobby.webm／spire.webm 剪成兩支片：
 *   acceptance.mp4：驗收片，整局照時間順序，第 1 層與結局原速，中段加速並在畫面標「加速 N×」。
 *   promo.mp4：宣傳片，約 60 秒，標題卡與片尾卡都疊在真實錄影的模糊畫面上。
 * 用法：node scripts/video/edit.mjs <錄影目錄> <輸出目錄>
 * 需要 PATH 上有 ffmpeg（含 libass、libx264）。字幕用微軟正黑體（C:/Windows/Fonts）。
 * 另輸出 acceptance.json／promo.json：每個片段在成片中的起訖秒數與每句字幕的時間，供審片對時。
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [IN, OUT] = process.argv.slice(2);
if (!IN || !OUT) throw new Error('用法：node scripts/video/edit.mjs <錄影目錄> <輸出目錄>');
mkdirSync(join(OUT, 'tmp'), { recursive: true });
const ev = JSON.parse(readFileSync(join(IN, 'events.json'), 'utf8'));
const W = 1280; const H = 900; const FPS = 30;
const FONTS = 'C:/Windows/Fonts';

const ff = (args) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`ffmpeg 失敗：${args.join(' ')}`);
};
const sec = (ms) => ms / 1000;
const find = (track, pred) => {
  const e = ev[track].find(pred);
  if (!e) throw new Error(`events.json 找不到 ${track} 事件`);
  return e;
};
const lastOf = (track, pred) => [...ev[track]].reverse().find(pred);
const floorStart = (n) => find('spire', (e) => e.kind === 'floor' && e.floor === n);
const victoryOf = (n) => find('spire', (e) => e.kind === 'victory' && e.floor === n);
const restAt = (n) => find('spire', (e) => e.kind === 'rest' && e.floor === n);

// 片段：{ src, from, to（秒，來源影片時間）, speed, blur, badge, captions:[{at（來源秒）, text}] }
function render(name, segments, overlays) {
  const parts = [];
  let cursor = 0;
  const subs = [];
  segments.forEach((s, i) => {
    const dur = (s.to - s.from) / s.speed;
    const file = join(OUT, 'tmp', `${name}-${String(i).padStart(2, '0')}.mov`);
    const vf = [`trim=start=${s.from}:end=${s.to}`, `setpts=(PTS-STARTPTS)/${s.speed}`, `fps=${FPS}`, `scale=${W}:${H}`];
    if (s.blur) vf.push('boxblur=12:2', 'eq=brightness=-0.15');
    ff(['-i', join(IN, `${s.src}.webm`), '-vf', vf.join(','), '-an', '-c:v', 'prores_ks', '-profile:v', '1', file]);
    parts.push(file);
    if (s.badge) subs.push({ start: cursor, end: cursor + dur, text: s.badge, style: 'Badge' });
    for (const c of s.captions ?? []) {
      const at = cursor + (c.at - s.from) / s.speed;
      subs.push({ start: at, end: Math.min(at + (c.hold ?? 2.5), cursor + dur), text: c.text, style: c.style ?? 'Cap' });
    }
    s.outStart = cursor; s.outEnd = cursor + dur;
    cursor += dur;
  });
  for (const o of overlays ?? []) subs.push(o);
  // 同一層的字幕不重疊：後一句出現時前一句收掉。
  const caps = subs.filter((x) => x.style === 'Cap').sort((a, b) => a.start - b.start);
  caps.forEach((c, i) => { if (caps[i + 1] && caps[i + 1].start < c.end) c.end = caps[i + 1].start; });

  const list = join(OUT, 'tmp', `${name}.txt`);
  writeFileSync(list, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
  const joined = join(OUT, 'tmp', `${name}.mov`);
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);

  const ass = join(OUT, 'tmp', `${name}.ass`);
  writeFileSync(ass, assFile(subs.filter((x) => x.end - x.start > 0.05)));
  const out = join(OUT, `${name}.mp4`);
  const assArg = ass.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  ff(['-i', joined, '-vf', `ass='${assArg}':fontsdir='${FONTS.replace(':', '\\:')}'`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out]);
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({
    duration: cursor,
    segments: segments.map(({ src, from, to, speed, outStart, outEnd, badge }) => ({ src, from, to, speed, outStart, outEnd, badge })),
    subtitles: subs.sort((a, b) => a.start - b.start),
  }, null, 2));
  console.log(`${out} ${cursor.toFixed(1)}s`);
}

function assTime(t) {
  const cs = Math.round(t * 100);
  const h = Math.floor(cs / 360000); const m = Math.floor(cs / 6000) % 60; const s = Math.floor(cs / 100) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
function assFile(subs) {
  const style = (n, size, align, mv, back, bold = 1) =>
    `Style: ${n},Microsoft JhengHei,${size},&H00FFFFFF,&H00FFFFFF,&H00000000,${back},${bold},0,0,0,100,100,0,0,3,14,0,${align},40,40,${mv},1`;
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    style('Cap', 42, 2, 46, '&H30000000'),
    style('Badge', 34, 9, 24, '&H200050C8'),
    style('Chapter', 30, 7, 24, '&H40000000'),
    style('Title', 92, 5, 0, '&HFF000000'),
    style('Sub', 44, 5, 0, '&HFF000000', 0),
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...subs.map((s) => `Dialogue: ${s.style === 'Cap' ? 1 : 0},${assTime(s.start)},${assTime(s.end)},${s.style},,0,0,${s.mv ?? 0},,${s.text}`),
    '',
  ].join('\n');
}

const L = (e) => sec(e.t);
const lobbyScene = find('lobby', (e) => e.kind === 'scene');
const lobbyClick = find('lobby', (e) => e.text.startsWith('點「開始遊戲」'));
const lobbyFound = find('lobby', (e) => e.text.startsWith('在大廳找到'));
const spireScene = find('spire', (e) => e.kind === 'scene');
const pickChar = find('spire', (e) => e.text.startsWith('選擇角色'));
const end = find('spire', (e) => e.kind === 'end');
const lastFloor = end.floor;
const cleared = end.text === '通關！';
const spireEnd = L(end) + 3.5;

const spireCaps = (from, to, { plays = true } = {}) => ev.spire
  .filter((e) => L(e) >= from && L(e) < to && (plays || !['play', 'endturn'].includes(e.kind)))
  .map((e) => ({
    at: L(e),
    hold: ['play', 'endturn'].includes(e.kind) ? 1.2 : 2.8,
    text: e.kind === 'play' ? `出牌：${e.text}` : e.kind === 'victory' ? `${e.text}（剩 ${e.hp} 生命）`
      : e.kind === 'rest' ? `${e.text}：休息回血` : e.kind === 'end' ? (cleared ? '通關！整局 11 層打完' : `結算：${e.text}，止步第 ${e.floor} 層`) : e.text,
  }))
  // 0.3 秒內接連的兩條字幕合成一條，前一條才不會一閃就被蓋掉。
  .reduce((acc, c) => {
    const prev = acc[acc.length - 1];
    if (prev && c.at - prev.at < 0.3) return [...acc.slice(0, -1), { ...c, at: prev.at, text: `${prev.text}　${c.text}` }];
    return [...acc, c];
  }, []);

// ---------- 驗收片 ----------
const midFrom = L(floorStart(2)) - 0.3;
const bossFrom = L(floorStart(lastFloor)) - 0.3;
const SPEED_MID = 5; const SPEED_BOSS = 2;
const acceptance = [
  { src: 'lobby', from: L(lobbyScene) - 0.2, to: L(lobbyClick) + 0.6, speed: 1,
    captions: ev.lobby.map((e) => ({ at: L(e), text: e.text, hold: 3 })) },
  { src: 'spire', from: L(spireScene) - 0.3, to: midFrom, speed: 1,
    captions: [{ at: L(spireScene) - 0.3, text: '切到遊戲分頁（spire.yanchen.app）', hold: 1.3 }, ...spireCaps(L(spireScene) - 0.2, midFrom)] },
  { src: 'spire', from: midFrom, to: bossFrom, speed: SPEED_MID, badge: `加速 ${SPEED_MID}×　第 2–${lastFloor - 1} 層`,
    captions: spireCaps(midFrom, bossFrom, { plays: false }).map((c) => ({ ...c, hold: 2.8 * SPEED_MID })) },
  { src: 'spire', from: bossFrom, to: L(end) - 1, speed: SPEED_BOSS, badge: `加速 ${SPEED_BOSS}×　第 ${lastFloor} 層頭目戰`,
    captions: spireCaps(bossFrom, L(end) - 1, { plays: false }).map((c) => ({ ...c, hold: 2.8 * SPEED_BOSS })) },
  { src: 'spire', from: L(end) - 1, to: spireEnd, speed: 1, captions: spireCaps(L(end) - 1, spireEnd) },
];
render('acceptance', acceptance, [
  { start: 0, end: 4, text: '驗收：正式站 game.yanchen.app 登入 → 殺戮尖塔打完一局', style: 'Chapter' },
]);

// ---------- 宣傳片 ----------
const v1 = victoryOf(1);
const elite = victoryOf(5);
const rest = lastOf('spire', (e) => e.kind === 'rest');
const bossStart = floorStart(lastFloor);
const clip = (src, from, to, captions = []) => ({
  src, from, to, speed: 1, captions: captions.map((c) => ({ ...c, hold: Math.min(c.hold, to - c.at) })),
});
const promo = [
  { ...clip('spire', L(pickChar) + 0.1, L(pickChar) + 3.6), blur: true },
  clip('lobby', L(lobbyFound) - 0.6, L(lobbyClick) + 0.6, [{ at: L(lobbyFound) - 0.6, text: '遊戲王大廳登入，一鍵開打', hold: 4 }]),
  clip('spire', L(pickChar) + 0.05, L(floorStart(1)) + 1.2, [{ at: L(pickChar) + 0.05, text: '選角：鐵甲戰士', hold: 4 }]),
  clip('spire', L(floorStart(1)) + 1.2, L(v1) + 0.3, [{ at: L(floorStart(1)) + 1.2, text: '雙擊出牌，算好每回合 3 點能量', hold: 4 }]),
  clip('spire', L(v1) + 0.3, L(floorStart(2)) - 0.2, [{ at: L(v1) + 0.3, text: '贏了挑一張卡，牌組越打越強', hold: 4 }]),
  clip('spire', L(elite) - 6, L(elite) + 0.6, [{ at: L(elite) - 6, text: '第 5 層菁英怪', hold: 3 }]),
  clip('spire', L(rest) - 0.2, L(rest) + 2.6, [{ at: L(rest) - 0.2, text: '營火：休息回血', hold: 2.8 }]),
  clip('spire', L(floorStart(9)) - 0.2, L(floorStart(9)) + 5, [{ at: L(floorStart(9)) - 0.2, text: '一路爬到第 9 層', hold: 3 }]),
  clip('spire', L(bossStart) - 0.3, L(bossStart) + 6, [{ at: L(bossStart) - 0.3, text: `第 ${lastFloor} 層：最終頭目`, hold: 3.5 }]),
  clip('spire', L(end) - 5, L(end) + 3.5, [{ at: L(end) - 0.2, text: cleared ? '通關！' : '這局倒在頭目手上，再來一局', hold: 3.7 }]),
  { ...clip('spire', L(end) + 3.5 - 3.5, L(end) + 3.5), blur: true },
];
const totalPromo = promo.reduce((a, s) => a + (s.to - s.from), 0);
const ctaStart = totalPromo - 3.5;
render('promo', promo, [
  { start: 0, end: 3.5, text: 'React 殺戮尖塔', style: 'Title', mv: 0 },
  { start: 0, end: 3.5, text: '{\\pos(640,560)}單人爬塔卡牌 · 11 層 · 遊戲王大廳帳號直接玩', style: 'Sub' },
  { start: ctaStart, end: totalPromo, text: 'game.yanchen.app', style: 'Title' },
  { start: ctaStart, end: totalPromo, text: '{\\pos(640,560)}登入大廳 → 殺戮尖塔 → 開始遊戲', style: 'Sub' },
]);
