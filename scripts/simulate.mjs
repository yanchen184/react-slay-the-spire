import { playRun } from '../src/game/bots.js';
import { summarize } from '../src/game/metrics.js';

const runs = Number(process.argv[2] ?? 300);
const characters = ['ironclad', 'silent', 'defect'];
const results = [];
for (const bot of ['strong', 'weak']) {
  for (const characterId of characters) {
    for (let i = 0; i < runs; i += 1) {
      results.push({ bot, characterId, ...playRun({ seed: i + 1, characterId, bot }) });
    }
  }
}
console.log(JSON.stringify(summarize(results), null, 2));
