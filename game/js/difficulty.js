/**
 * 对战难度。
 *
 * 地狱 = 原版纳什策略采样，AI 目标胜率 50%。
 * 困难 / 普通 / 简单 = 在纳什采样中混入不同比例的“随机失手”，
 * 使 AI 对纳什玩家的模拟胜率约为 40% / 30% / 15%。
 *
 * mistakeChance 是经过 5000 局“纳什玩家 vs 难度 AI”模拟校准的失手概率：
 *   地狱 0.00   -> AI 得分约 0.497
 *   困难 0.19   -> AI 得分约 0.408
 *   普通 0.43   -> AI 得分约 0.299
 *   简单 0.90   -> AI 得分约 0.154
 *
 * 失手时从当前合法动作中均匀抽取一个，而不是直接让 AI 出欠费招。
 * 实际对局会因玩家水平与随机性波动；这里的百分比用于设计基准。
 */

export const DIFFICULTIES = {
  hell: {
    key: "hell",
    label: "地狱",
    tag: "HELL",
    ratio: 1,
    aiRate: 0.5,
    mistakeChance: 0,
    desc: "纯纳什模型。AI 目标胜率 50%，对应基准 100%。",
  },
  hard: {
    key: "hard",
    label: "困难",
    tag: "HARD",
    ratio: 0.8,
    aiRate: 0.4,
    mistakeChance: 0.19,
    desc: "AI 目标胜率 40%，对应纳什基准的 80%。",
  },
  normal: {
    key: "normal",
    label: "普通",
    tag: "NORMAL",
    ratio: 0.6,
    aiRate: 0.3,
    mistakeChance: 0.43,
    desc: "AI 目标胜率 30%，对应纳什基准的 60%。",
  },
  easy: {
    key: "easy",
    label: "简单",
    tag: "EASY",
    ratio: 0.3,
    aiRate: 0.15,
    mistakeChance: 0.9,
    desc: "AI 目标胜率 15%，对应纳什基准的 30%。",
  },
};

export const DIFFICULTY_ORDER = ["hell", "hard", "normal", "easy"];
export const DEFAULT_DIFFICULTY = "normal";

export function getDifficulty(key) {
  return DIFFICULTIES[key] || DIFFICULTIES[DEFAULT_DIFFICULTY];
}
