import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import {
  createGame, canAfford, maxHits, runRound, defValid, applyMove,
} from "../game/js/engine.js";
import { SKILLS } from "../game/js/skills.js";
import {
  chooseAiAction, makeStateKey, theoreticalAiWinRate, getRawDistribution,
} from "../game/js/ai.js";
import {
  DIFFICULTIES, DIFFICULTY_ORDER, DEFAULT_DIFFICULTY, getDifficulty,
} from "../game/js/difficulty.js";
import {
  STORY_CHAPTERS, createStoryProgress, normalizeStoryProgress,
  chapterUnlocked, chapterCompleted, applyChapterRewards, getStoryChapter, storyEntryState,
} from "../game/js/story.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, "../game");

function loadGzipJSON(name) {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(gameDir, "data", name))).toString("utf8"));
}

const POLICY = loadGzipJSON("jie_pi.json.gz");
const VALUE = loadGzipJSON("jie_V.json.gz");

function gameWith(p0 = {}, p1 = {}) {
  const game = createGame();
  Object.assign(game.players[0], p0);
  Object.assign(game.players[1], p1);
  return game;
}

test("策略表完整装载", () => {
  assert.equal(Object.keys(POLICY).length, 63504);
  assert.equal(Object.keys(VALUE).length, 63504);
  assert.ok(Object.hasOwn(POLICY, "4,2,1,4,2,1"));
  assert.ok(Object.hasOwn(VALUE, "4,2,1,4,2,1"));
});

test("初始状态与资源上限", () => {
  const game = createGame();
  assert.deepEqual(game.players[0], { hp: 2, pt: 2, tk: 1, dead: false, opGain: 0, maxHp: 2 });
  assert.equal(game.round, 0);
  assert.equal(game.over, false);
});

test("进攻对进攻：枪×3 vs 电波×1", () => {
  const game = gameWith({ pt: 5 }, { pt: 2 });
  const result = runRound(game, { sid: 1, n: 3 }, { sid: 2, n: 1 });
  assert.deepEqual(result.damage, [0.5, 2]);
  assert.equal(game.players[0].hp, 1.5);
  assert.equal(game.players[1].hp, 0);
  assert.equal(game.players[1].dead, true);
  assert.equal(game.winner, 0);
});

test("防御按单次费用判断：小防挡住枪×5", () => {
  const game = gameWith({}, { pt: 5 });
  const result = runRound(game, { sid: 11, n: 1 }, { sid: 1, n: 5 });
  assert.deepEqual(result.damage, [0, 0]);
  assert.equal(result.events.some((event) => event.type === "blocked"), true);
  assert.equal(game.players[1].pt, 0);
});

test("大吸吸收免单：转化免单且免单数不再封顶", () => {
  const game = gameWith({ pt: 2, tk: 1 }, { tk: 2 });
  const result = runRound(game, { sid: 16, n: 1 }, { sid: 14, n: 2 });
  assert.deepEqual(result.damage, [0, 0]);
  assert.equal(game.players[0].pt, 1);
  assert.equal(game.players[0].tk, 5);
  assert.equal(game.players[1].tk, 0);
});

test("网页规则：反弹可以挡下免单并原样弹回", () => {
  const game = gameWith({}, { tk: 2 });
  const result = runRound(game, { sid: 10, n: 1 }, { sid: 14, n: 2 });
  assert.deepEqual(result.damage, [0, 1]);
  assert.equal(game.players[0].hp, 2);
  assert.equal(game.players[1].hp, 1);
  assert.equal(defValid(SKILLS[10], SKILLS[14]), true);
});

test("世界末日 vs 枪×3：双方同时归零", () => {
  const game = gameWith({ pt: 20 }, { pt: 3 });
  const result = runRound(game, { sid: 24, n: 1 }, { sid: 1, n: 3 });
  assert.deepEqual(result.damage, [2, 9.5]);
  assert.equal(game.winner, "draw");
  assert.equal(game.players[0].dead, true);
  assert.equal(game.players[1].dead, true);
});

test("世界末日按普通攻击结算：大摩可以挡下", () => {
  const game = gameWith({ pt: 20 }, {});
  const result = runRound(game, { sid: 24, n: 1 }, { sid: 20, n: 1 });
  assert.deepEqual(result.damage, [0, 0]);
  assert.equal(result.events.some((event) => event.type === "blocked" && event.defender === 1), true);
  assert.equal(game.over, false);
  assert.equal(game.players[0].hp, 2);
});

test("拉惩罚吸：造成 1 点伤害", () => {
  const game = gameWith({}, {});
  const result = runRound(game, { sid: 17, n: 1 }, { sid: 15, n: 1 });
  assert.deepEqual(result.damage, [0, 1]);
  assert.equal(game.players[1].hp, 1);
  assert.equal(result.events.some((event) => event.type === "pull"), true);
});

test("大拉惩罚大吸：造成 4 点伤害", () => {
  const game = gameWith({ pt: 2 }, { pt: 2 });
  const result = runRound(game, { sid: 18, n: 1 }, { sid: 16, n: 1 });
  assert.deepEqual(result.damage, [0, 4]);
  assert.equal(game.players[0].pt, 1);
  assert.equal(game.players[1].pt, 1);
  assert.equal(game.winner, 0);
});

test("摩擦遇到运营：自损 1.5", () => {
  const game = gameWith({}, {});
  const result = runRound(game, { sid: 19, n: 1 }, { sid: 9, n: 1 });
  assert.deepEqual(result.damage, [1.5, 0]);
  assert.equal(game.players[0].hp, 0.5);
  assert.equal(game.players[1].pt, 3);
  assert.equal(result.events.some((event) => event.type === "friction"), true);
});

test("攻击可以穿透拉：网页版按无防御动作处理", () => {
  const game = gameWith({}, {});
  const result = runRound(game, { sid: 1, n: 1 }, { sid: 17, n: 1 });
  assert.deepEqual(result.damage, [0, 1]);
  assert.equal(game.players[1].hp, 1);
});

test("吸费收益按轮末封顶", () => {
  const game = gameWith({ pt: 20 }, { pt: 5 });
  const result = runRound(game, { sid: 15, n: 1 }, { sid: 1, n: 5 });
  assert.deepEqual(result.damage, [0, 0]);
  assert.equal(game.players[0].pt, 20);
  assert.equal(game.players[1].pt, 0);
});

test("多重攻击发数上限", () => {
  const game = gameWith({ pt: 2 }, {});
  assert.equal(maxHits(game.players[0], SKILLS[1]), 2);
  assert.equal(maxHits(game.players[0], SKILLS[3]), 0);
  assert.equal(maxHits(game.players[0], SKILLS[14]), 1);
  assert.equal(canAfford(game.players[0], SKILLS[14], 1), true);
  assert.equal(canAfford(game.players[0], SKILLS[14], 2), false);
});

test("AI 初始策略命中纳什表，且动作全部合法", () => {
  const game = createGame();
  const key = makeStateKey(game.players[1], game.players[0]);
  assert.equal(key, "4,2,1,4,2,1");
  const raw = getRawDistribution(POLICY, game.players[1], game.players[0]);
  assert.equal(raw.key, key);
  assert.ok(Array.isArray(raw.entries));

  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  const seen = new Set();
  for (let i = 0; i < 500; i += 1) {
    const action = chooseAiAction(game, POLICY, rng);
    seen.add(`${action.sid}:${action.n}`);
    assert.equal(action.tableHit, true);
    assert.ok(canAfford(game.players[1], SKILLS[action.sid], action.n));
    assert.ok(action.n <= maxHits(game.players[1], SKILLS[action.sid]));
    assert.ok(action.probability > 0 && action.probability <= 1);
  }
  assert.ok(seen.size > 1, "按概率采样不应永远只出同一招");
});

test("难度配置与 AI 失手采样", () => {
  assert.deepEqual(DIFFICULTY_ORDER, ["hell", "hard", "normal", "easy"]);
  assert.equal(DEFAULT_DIFFICULTY, "normal");
  assert.equal(getDifficulty("unknown").key, "normal");
  assert.equal(DIFFICULTIES.hell.ratio, 1);
  assert.equal(DIFFICULTIES.hard.ratio, 0.8);
  assert.equal(DIFFICULTIES.normal.ratio, 0.6);
  assert.equal(DIFFICULTIES.easy.ratio, 0.3);
  assert.equal(DIFFICULTIES.hell.mistakeChance, 0);
  assert.ok(DIFFICULTIES.easy.mistakeChance > DIFFICULTIES.normal.mistakeChance);

  const game = createGame();
  const hell = chooseAiAction(game, POLICY, () => 0, "hell");
  assert.notEqual(hell.source, "mistake");
  const easy = chooseAiAction(game, POLICY, () => 0, "easy");
  assert.equal(easy.source, "mistake");
  assert.equal(easy.difficulty, "easy");
  assert.ok(canAfford(game.players[1], SKILLS[easy.sid], easy.n));
  assert.ok(easy.n <= maxHits(game.players[1], SKILLS[easy.sid]));
});

test("AI 资源匮乏时会过滤欠费动作", () => {
  const game = gameWith({}, { pt: 0, tk: 0 });
  for (let i = 0; i < 80; i += 1) {
    const action = chooseAiAction(game, POLICY, Math.random);
    assert.ok(canAfford(game.players[1], SKILLS[action.sid], action.n));
    assert.ok(action.n <= maxHits(game.players[1], SKILLS[action.sid]));
  }
});

test("AI 近似胜率从值表换算", () => {
  const game = createGame();
  const rate = theoreticalAiWinRate(game, VALUE);
  assert.ok(rate > 0.49 && rate < 0.51);
});

test("随机对局一百局不产生非法状态", () => {
  let seed = 7;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let match = 0; match < 100; match += 1) {
    const game = createGame();
    let guard = 0;
    while (!game.over && guard < 200) {
      guard += 1;
      const a = chooseAiAction(game, POLICY, rng);
      const me = game.players[0];
      const legal = [];
      for (const sk of Object.values(SKILLS)) {
        const max = maxHits(me, sk);
        for (let n = 1; n <= max; n += 1) legal.push({ sid: sk.id, n });
      }
      const p = legal[Math.floor(rng() * legal.length)];
      runRound(game, p, a);
      for (const player of game.players) {
        assert.ok(Number.isFinite(player.hp));
        assert.ok(player.pt >= 0 && player.pt <= 20);
        assert.ok(player.tk >= 0);
      }
    }
    assert.ok(guard < 200);
    assert.ok(game.over || guard === 200);
  }
});

test("故事序章、第一章、第二章的解锁、奖励与对手合法性", () => {
  const progress = createStoryProgress();
  assert.equal(STORY_CHAPTERS.length, 8);
  assert.equal(progress.skills.length, 5);
  assert.equal(chapterUnlocked(progress, "chapter1"), false);
  assert.equal(chapterCompleted(progress, "prologue"), false);

  const prologue = getStoryChapter("prologue");
  progress.completed.push("prologue");
  applyChapterRewards(progress, prologue);
  assert.equal(chapterUnlocked(progress, "chapter1"), true);

  const chapter1 = getStoryChapter("chapter1");
  const oldTicket = chapter1.steps.find((step) => step.type === "battle" && step.opponent.id === "old-ticket");
  assert.ok(oldTicket);
  assert.equal(oldTicket.opponent.deck.some((entry) => entry.sid === 13), false);
  progress.completed.push("chapter1");
  applyChapterRewards(progress, chapter1);
  assert.ok(progress.skills.includes(3));
  assert.ok(progress.skills.includes(13));
  assert.equal(progress.bonuses.opGain, 1);
  assert.equal(chapterUnlocked(progress, "chapter2"), true);

  const chapter2 = getStoryChapter("chapter2");
  assert.equal(chapter2.playable, true);
  const dingSan = chapter2.steps.find((step) => step.type === "battle" && step.opponent.id === "ding-san");
  assert.ok(dingSan);
  assert.equal(dingSan.opponent.deck.some((entry) => entry.sid === 13), true);
  progress.completed.push("chapter2");
  applyChapterRewards(progress, chapter2);
  for (const sid of [4, 5, 10, 15, 17]) assert.ok(progress.skills.includes(sid));
  assert.equal(progress.bonuses.hp, 1);
  assert.ok(progress.memories.length >= 4);

  const normalized = normalizeStoryProgress({ ...progress, skills: [1, 1, 999, 3] });
  assert.deepEqual(normalized.skills, [1, 3]);

  assert.equal(storyEntryState("prologue").skills.length, 5);
  assert.equal(storyEntryState("chapter2").skills.length, 7);
  assert.equal(storyEntryState("chapter3").skills.length, 12);
  assert.equal(storyEntryState("chapter6").skills.length, 20);
  assert.equal(storyEntryState("finale").skills.length, 24);
  assert.equal(storyEntryState("chapter1").skills.length, 5);
});

test("结的心印升级会按 opGain 增加点数收益", () => {
  const game = createGame();
  game.players[0].opGain = 1;
  applyMove(game.players[0], SKILLS[9], 1);
  assert.equal(game.players[0].pt, 4);
  applyMove(game.players[0], SKILLS[9], 1);
  assert.equal(game.players[0].pt, 6);
});

test("结的收益提升会将点数上限提高到 30 / 40", () => {
  const game30 = gameWith({ pt: 29, opGain: 1 }, {});
  runRound(game30, { sid: 9, n: 1 }, { sid: 9, n: 1 });
  assert.equal(game30.players[0].pt, 30);
  const game40 = gameWith({ pt: 39, opGain: 2 }, {});
  runRound(game40, { sid: 9, n: 1 }, { sid: 9, n: 1 });
  assert.equal(game40.players[0].pt, 40);
});
