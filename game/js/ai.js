import { SKILLS } from "./skills.js";
import { canAfford, legalActions, maxHits, HP_MIN, HP_MAX, PT_MAX } from "./engine.js";
import { getDifficulty } from "./difficulty.js";

/** 和原版网页一致：把实时状态压成策略表使用的六元组。 */
export function makeStateKey(player, opponent) {
  const h = Math.max(HP_MIN, Math.min(HP_MAX, Math.floor(player.hp * 2)));
  const hOpp = Math.max(HP_MIN, Math.min(HP_MAX, Math.floor(opponent.hp * 2)));
  const pt = Math.max(0, Math.min(PT_MAX, Math.floor(player.pt)));
  const ptOpp = Math.max(0, Math.min(PT_MAX, Math.floor(opponent.pt)));
  const tk = Math.max(0, Math.min(2, Math.floor(player.tk)));
  const tkOpp = Math.max(0, Math.min(2, Math.floor(opponent.tk)));
  return [h, pt, tk, hOpp, ptOpp, tkOpp].join(",");
}

export function getRawDistribution(policy, player, opponent) {
  const key = makeStateKey(player, opponent);
  return { key, entries: policy?.[key] || null };
}

function fallbackAction(player) {
  if (canAfford(player, SKILLS[9], 1)) return { sid: 9, n: 1, probability: 1, source: "fallback" };
  const legal = legalActions(player);
  if (legal.length > 0) return { ...legal[0], probability: 1, source: "fallback" };
  return { sid: 9, n: 1, probability: 1, source: "fallback" };
}

/**
 * 从原版策略表按概率采样 AI 的这一手。
 * 若查表结果包含当前资源不允许的动作，会先过滤并重新归一化，避免 AI 出“欠费招”。
 */
export function chooseAiAction(game, policy, rng = Math.random, difficultyKey = "hell") {
  const me = game.players[1];
  const opponent = game.players[0];
  const { key, entries } = getRawDistribution(policy, me, opponent);
  const mode = getDifficulty(difficultyKey);

  // 低难度不是让 AI 出欠费招，而是在合法动作中偶尔“失手”。
  // 失手概率来自纳什对纳什的校准模拟；地狱为 0。
  if (mode.mistakeChance > 0 && rng() < mode.mistakeChance) {
    const legal = legalActions(me);
    if (legal.length > 0) {
      const chosen = legal[Math.floor(rng() * legal.length)];
      return {
        sid: chosen.sid,
        n: chosen.n,
        probability: 1 / legal.length,
        source: "mistake",
        difficulty: mode.key,
        stateKey: key,
        tableHit: Boolean(entries),
      };
    }
  }

  if (!entries || entries.length === 0) {
    return { ...fallbackAction(me), stateKey: key, tableHit: false, difficulty: mode.key };
  }

  const legal = entries
    .map(([sid, n, probability]) => ({ sid, n, probability }))
    .filter((entry) => {
      const sk = SKILLS[entry.sid];
      return sk && Number.isInteger(entry.n) && entry.n >= 1 &&
        Number.isFinite(entry.probability) && entry.probability > 0 &&
        canAfford(me, sk, entry.n) &&
        entry.n <= maxHits(me, sk);
    });

  if (legal.length === 0) {
    return { ...fallbackAction(me), stateKey: key, tableHit: true, filtered: true, difficulty: mode.key };
  }

  const total = legal.reduce((sum, entry) => sum + entry.probability, 0);
  if (!(total > 0)) {
    return { ...fallbackAction(me), stateKey: key, tableHit: true, filtered: true, difficulty: mode.key };
  }

  let roll = rng() * total;
  let chosen = legal[legal.length - 1];
  for (const entry of legal) {
    roll -= entry.probability;
    if (roll <= 0) {
      chosen = entry;
      break;
    }
  }

  return {
    sid: chosen.sid,
    n: chosen.n,
    probability: chosen.probability / total,
    rawProbability: chosen.probability,
    stateKey: key,
    tableHit: true,
    alternatives: legal.length,
    difficulty: mode.key,
  };
}

/** 值表是 AI 视角的 V，换算成 AI 的近似胜率。 */
export function theoreticalAiWinRate(game, valueTable) {
  if (!valueTable) return 0.5;
  const me = game.players[1];
  const opponent = game.players[0];
  const key = makeStateKey(me, opponent);
  const value = valueTable[key];
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, (1 + value) / 2));
}

export function chosenActionScore(action) {
  return Number.isFinite(action?.probability) ? action.probability : 0;
}

/* ------------------------------------------------------------------ */
/* Non-boss story policies with symmetric 结 upgrades                  */
/* ------------------------------------------------------------------ */

const STORY_HP = [1, 2, 3, 4, 5, 6, 8, 10, 12];

function storyHpBucket(value) {
  let best = STORY_HP[0];
  for (const choice of STORY_HP) {
    if (Math.abs(choice - value) < Math.abs(best - value)) best = choice;
  }
  return best;
}

function storyPtBucket(value) {
  return Math.max(0, Math.min(20, Math.floor(value / 2) * 2));
}

export function storyStateKey(player, opponent, gain) {
  const h0 = storyHpBucket(Math.max(1, Math.ceil(player.hp * 2)));
  const h1 = storyHpBucket(Math.max(1, Math.ceil(opponent.hp * 2)));
  const pt0 = storyPtBucket(player.pt);
  const pt1 = storyPtBucket(opponent.pt);
  const tk0 = Math.max(0, Math.min(2, Math.floor(player.tk)));
  const tk1 = Math.max(0, Math.min(2, Math.floor(opponent.tk)));
  return `o${gain}|${h0},${pt0},${tk0},${h1},${pt1},${tk1}`;
}

export function chooseStoryPolicyAction(game, policy, gain, rng = Math.random, difficultyKey = "hell", options = {}) {
  const me = game.players[1];
  const opponent = game.players[0];
  const stateOpponent = options.capPlayerPoints
    ? { ...opponent, pt: Math.min(3, opponent.pt || 0) }
    : opponent;
  const key = storyStateKey(me, stateOpponent, gain);
  const entries = policy?.[key] || null;
  const mode = getDifficulty(difficultyKey);
  if (mode.mistakeChance > 0 && rng() < mode.mistakeChance) {
    const legal = legalActions(me);
    if (legal.length > 0) {
      const chosen = legal[Math.floor(rng() * legal.length)];
      return {
        sid: chosen.sid, n: chosen.n, probability: 1 / legal.length,
        source: "story-op-mistake", difficulty: mode.key, stateKey: key, tableHit: Boolean(entries),
      };
    }
  }
  if (!entries || entries.length === 0) {
    const legal = legalActions(me);
    const fallback = legal[0] || { sid: 9, n: 1 };
    return { ...fallback, probability: 1, source: "story-op-fallback", stateKey: key, tableHit: false, difficulty: mode.key };
  }
  const legal = entries
    .map(([sid, n, probability]) => ({ sid, n, probability }))
    .filter((entry) => {
      const sk = SKILLS[entry.sid];
      return sk && Number.isInteger(entry.n) && entry.n >= 1 &&
        Number.isFinite(entry.probability) && entry.probability > 0 &&
        canAfford(me, sk, entry.n) && entry.n <= maxHits(me, sk);
    });
  if (legal.length === 0) {
    const pool = legalActions(me);
    const fallback = pool[0] || { sid: 9, n: 1 };
    return { ...fallback, probability: 1, source: "story-op-fallback", stateKey: key, tableHit: true, difficulty: mode.key };
  }
  const total = legal.reduce((sum, entry) => sum + entry.probability, 0);
  let roll = rng() * total;
  let chosen = legal[legal.length - 1];
  for (const entry of legal) {
    roll -= entry.probability;
    if (roll <= 0) { chosen = entry; break; }
  }
  return {
    sid: chosen.sid, n: chosen.n, probability: chosen.probability / total,
    rawProbability: chosen.probability, stateKey: key, tableHit: true,
    alternatives: legal.length, difficulty: mode.key, source: "story-op-policy",
  };
}

/* ------------------------------------------------------------------ */
/* Boss-only phase policies                                            */
/* ------------------------------------------------------------------ */

const BOSS_AI_HP = {
  1: [1, 2, 3, 4],
  2: [1, 2, 3, 4],
  // 第三阶段：四个留样盒的血量和 = 3 + 3 + 3 + 4.5 = 13.5
  3: [9, 15, 21, 27],
};
const BOSS_PLAYER_HP = Array.from({ length: 12 }, (_, index) => index + 1);
const BOSS_PHASE_SKILLS = {
  1: new Set([1, 2, 9, 11, 14]),
  2: new Set([1, 2, 3, 4, 5, 6, 7, 10, 11, 13, 15, 16, 17, 18, 19, 21]),
  3: new Set(Object.keys(SKILLS).map(Number)),
};

function nearestBucket(value, choices) {
  let best = choices[0];
  for (const choice of choices) {
    if (Math.abs(choice - value) < Math.abs(best - value)) best = choice;
  }
  return best;
}

function bossPtBucket(value) {
  return Math.max(0, Math.min(20, Math.floor(value / 2) * 2));
}

export function bossStateKey(player, opponent, phase) {
  const hpChoices = BOSS_AI_HP[phase] || BOSS_AI_HP[3];
  // 第一阶段/第二阶段：Boss 只“看见”玩家 0.5 血。
  // 第三阶段：Boss 只“看见”四个留样盒的总血量 13.5。
  const h0 = phase >= 3
    ? 27
    : nearestBucket(Math.max(1, Math.ceil(player.hp * 2)), hpChoices);
  const h1 = phase >= 3
    ? nearestBucket(Math.max(1, Math.ceil(opponent.hp * 2)), BOSS_PLAYER_HP)
    : 1;
  const pt0 = bossPtBucket(player.pt);
  const pt1 = bossPtBucket(opponent.pt);
  const tk0 = Math.max(0, Math.min(2, Math.floor(player.tk)));
  const tk1 = Math.max(0, Math.min(2, Math.floor(opponent.tk)));
  return `p${phase}|${h0},${pt0},${tk0},${h1},${pt1},${tk1}`;
}

function bossLegalActions(player, phase) {
  const allowed = BOSS_PHASE_SKILLS[phase] || BOSS_PHASE_SKILLS[3];
  return legalActions(player).filter((action) => allowed.has(action.sid));
}

function bossFallback(player, phase) {
  const legal = bossLegalActions(player, phase);
  if (legal.length > 0) return { ...legal[0], probability: 1, source: "boss-fallback" };
  return { sid: 9, n: 1, probability: 1, source: "boss-fallback" };
}

export function chooseBossAction(game, policy, phase, rng = Math.random, difficultyKey = "hell") {
  const me = game.players[1];
  const opponent = game.players[0];
  const key = bossStateKey(me, opponent, phase);
  const entries = policy?.[key] || null;
  const mode = getDifficulty(difficultyKey);
  const allowed = BOSS_PHASE_SKILLS[phase] || BOSS_PHASE_SKILLS[3];

  if (mode.mistakeChance > 0 && rng() < mode.mistakeChance) {
    const legal = bossLegalActions(me, phase);
    if (legal.length > 0) {
      const chosen = legal[Math.floor(rng() * legal.length)];
      return {
        sid: chosen.sid, n: chosen.n, probability: 1 / legal.length,
        source: "boss-mistake", difficulty: mode.key, stateKey: key, tableHit: Boolean(entries),
      };
    }
  }

  if (!entries || entries.length === 0) {
    return { ...bossFallback(me, phase), stateKey: key, tableHit: false, difficulty: mode.key };
  }

  const legal = entries
    .map(([sid, n, probability]) => ({ sid, n, probability }))
    .filter((entry) => {
      const sk = SKILLS[entry.sid];
      return sk && allowed.has(entry.sid) && Number.isInteger(entry.n) && entry.n >= 1 &&
        Number.isFinite(entry.probability) && entry.probability > 0 &&
        canAfford(me, sk, entry.n) && entry.n <= maxHits(me, sk);
    });
  if (legal.length === 0) {
    return { ...bossFallback(me, phase), stateKey: key, tableHit: true, filtered: true, difficulty: mode.key };
  }
  const total = legal.reduce((sum, entry) => sum + entry.probability, 0);
  if (!(total > 0)) {
    return { ...bossFallback(me, phase), stateKey: key, tableHit: true, filtered: true, difficulty: mode.key };
  }
  let roll = rng() * total;
  let chosen = legal[legal.length - 1];
  for (const entry of legal) {
    roll -= entry.probability;
    if (roll <= 0) { chosen = entry; break; }
  }
  return {
    sid: chosen.sid, n: chosen.n, probability: chosen.probability / total,
    rawProbability: chosen.probability, stateKey: key, tableHit: true,
    alternatives: legal.length, difficulty: mode.key, source: "boss-policy",
  };
}
