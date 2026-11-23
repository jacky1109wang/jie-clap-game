#!/usr/bin/env node
/**
 * 难度校准脚本。
 *
 * 玩家侧使用纯纳什策略采样，AI 侧调用真实的 chooseAiAction(..., difficulty)，
 * 模拟同等初始资源下的对局。输出 AI 得分（胜=1，平=0.5）。
 *
 * 运行：
 *   node tools/calibrate_difficulty.mjs [每档局数]
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import { createGame, runRound, canAfford, maxHits } from "../game/js/engine.js";
import { SKILLS } from "../game/js/skills.js";
import { makeStateKey, chooseAiAction } from "../game/js/ai.js";
import { DIFFICULTY_ORDER, DIFFICULTIES } from "../game/js/difficulty.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const GAMES = Math.max(100, Number(process.argv[2]) || 5000);
const POLICY = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "game/data/jie_pi.json.gz"))));

function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNash(player, opponent, rng) {
  const entries = POLICY[makeStateKey(player, opponent)] || [];
  const legal = entries
    .map(([sid, n, probability]) => ({ sid, n, probability }))
    .filter(({ sid, n, probability }) => {
      const skill = SKILLS[sid];
      return skill && n >= 1 && probability > 0 &&
        canAfford(player, skill, n) && n <= maxHits(player, skill);
    });
  if (legal.length === 0) return { sid: 9, n: 1 };
  const total = legal.reduce((sum, entry) => sum + entry.probability, 0);
  let roll = rng() * total;
  for (const entry of legal) {
    roll -= entry.probability;
    if (roll <= 0) return { sid: entry.sid, n: entry.n };
  }
  const last = legal[legal.length - 1];
  return { sid: last.sid, n: last.n };
}

function simulate(difficulty, games, seed) {
  const rng = mulberry32(seed);
  let aiWins = 0;
  let playerWins = 0;
  let draws = 0;
  let rounds = 0;
  for (let i = 0; i < games; i += 1) {
    const game = createGame();
    let r = 0;
    while (!game.over && r < 80) {
      const playerAction = sampleNash(game.players[0], game.players[1], rng);
      const aiAction = chooseAiAction(game, POLICY, rng, difficulty);
      runRound(game, playerAction, aiAction);
      r += 1;
    }
    rounds += r;
    if (game.over) {
      if (game.winner === 1) aiWins += 1;
      else if (game.winner === 0) playerWins += 1;
      else draws += 1;
    } else {
      draws += 1;
    }
  }
  return {
    difficulty,
    games,
    aiWins,
    playerWins,
    draws,
    aiScore: (aiWins + draws * 0.5) / games,
    averageRounds: rounds / games,
  };
}

console.log(`calibrating ${GAMES} games per difficulty...`);
const rows = DIFFICULTY_ORDER.map((key, index) => {
  const result = simulate(key, GAMES, 7000 + index * 997);
  return {
    mode: DIFFICULTIES[key].label,
    target: `${(DIFFICULTIES[key].aiRate * 100).toFixed(0)}%`,
    score: `${(result.aiScore * 100).toFixed(1)}%`,
    rounds: result.averageRounds.toFixed(2),
    "ai-wins": result.aiWins,
    "player-wins": result.playerWins,
    draws: result.draws,
  };
});
console.table(rows);
console.log("AI score treats a draw as 0.5. Results depend on seed and player model.");
