/**
 * 原版 1v1 的二十四式技能表。
 * 数据取自 chhhochhh.github.io/jie/1v1，保持字段与结算逻辑一致。
 */
export const SKILLS = {
  1:  { name: "枪",     type: "ATK",     cost: 1,  dmg: 1,   multi: true },
  2:  { name: "电波",   type: "ATK",     cost: 2,  dmg: 1,   multi: true },
  3:  { name: "致命",   type: "ATK",     cost: 3,  dmg: 1.5, multi: true },
  4:  { name: "地波",   type: "ATK",     cost: 4,  dmg: 2,   multi: true },
  5:  { name: "片波",   type: "ATK",     cost: 5,  dmg: 2.5, multi: true },
  6:  { name: "派波",   type: "ATK",     cost: 6,  dmg: 3,   multi: true },
  7:  { name: "气波",   type: "ATK",     cost: 7,  dmg: 3.5, multi: true },
  8:  { name: "青龙波", type: "ATK",     cost: 8,  dmg: 4,   multi: true },
  9:  { name: "结",     type: "OP",      cost: -1 },
  10: { name: "反弹",   type: "NORM",    defIds: [1, 14], rebound: true },
  11: { name: "小防",   type: "NORM",    defLo: 1, defHi: 2, defTicket: true },
  12: { name: "金龙波", type: "ATK",     cost: 12, dmg: 6,   multi: true },
  13: { name: "大防",   type: "NORM",    defLo: 3, defHi: 5 },
  14: { name: "免单",   type: "ATK",     ticket: 1, dmg: 0.5, multi: true },
  15: { name: "吸",     type: "DRAIN",   defLo: 1, defHi: 5, defTicket: true, drain: [[1, 5, 1]] },
  16: { name: "大吸",   type: "DRAIN",   cost: 1, defLo: 1, defHi: 5, defTicket: true, drain: [[1, 5, 2]] },
  17: { name: "拉",     type: "COUNTER", pull: true },
  18: { name: "大拉",   type: "COUNTER", cost: 1, pull: true, big: true },
  19: { name: "摩擦",   type: "DRAIN",   friction: true, defLo: 1, defHi: 8, defTicket: true, drain: [[1, 5, 1]] },
  20: { name: "大摩",   type: "DRAIN",   friction: true, big: true, defLo: 1, defHi: 99, defTicket: true, drain: [[1, 5, 2], [6, 8, 1]] },
  21: { name: "收",     type: "NORM",    cost: 1, defLo: 6, defHi: 7 },
  22: { name: "青龙收", type: "NORM",    cost: 1, defIds: [8] },
  23: { name: "金龙收", type: "NORM",    cost: 1, defIds: [12] },
  24: { name: "世界末日", type: "ATK",   cost: 20, dmg: 10, multi: false },
};

for (const key of Object.keys(SKILLS)) {
  const id = Number(key);
  SKILLS[key].id = id;
  SKILLS[key].label = String(id).padStart(2, "0");
}

export const SKILL_ORDER = [
  1, 2, 3, 4, 5, 6, 7, 8, 12, 14, 24,
  9,
  10, 11, 13, 21, 22, 23,
  15, 16, 19, 20,
  17, 18,
];

export const TYPE_META = {
  ATK:     { label: "攻击", short: "攻" },
  OP:      { label: "运营", short: "运" },
  NORM:    { label: "防御", short: "御" },
  DRAIN:   { label: "吸费", short: "吸" },
  COUNTER: { label: "反制", short: "反" },
};

export const LEGEND = ["ATK", "OP", "NORM", "DRAIN", "COUNTER"];

export function costText(sk) {
  if (sk.id === 14) return "1 免";
  if (sk.cost > 0) return `${sk.cost} 点`;
  if (sk.cost < 0) return "+1 点";
  return "0 点";
}

export function metaText(sk) {
  if (sk.type === "ATK") {
    if (sk.id === 24) return "10 伤 · 终结";
    if (sk.id === 14) return "0.5 伤/发 · 多重";
    return `${sk.dmg} 伤/发${sk.multi ? " · 多重" : ""}`;
  }
  if (sk.type === "OP") return "获得 1 点数";
  if (sk.type === "NORM") return "普通防御";
  if (sk.type === "DRAIN") return sk.friction ? "吸费 · 有反噬" : "吸费防御";
  if (sk.type === "COUNTER") return "惩罚吸费";
  return "";
}

export function describeSkill(sk) {
  if (sk.type === "ATK") {
    if (sk.id === 24) return "世界末日 — 消耗 20 点数，造成 10 伤害；按普通攻击参与攻防与多段结算。";
    if (sk.id === 14) return "免单 — 每发消耗 1 免单，造成 0.5 伤害，可发多枚。";
    return `${sk.name} — 每发消耗 ${sk.cost} 点数，造成 ${sk.dmg} 伤害${sk.multi ? "，可连续打出多发" : ""}。`;
  }
  if (sk.type === "OP") return "结 — 获得 1 点数。防守与运营，都是为了下一次出手。";
  if (sk.id === 10) return "反弹 — 挡下枪或免单，并把每一发伤害原样弹回攻击者。";
  if (sk.id === 11) return "小防 — 挡下单次费用 1~2 的攻击与免单，不赚费。";
  if (sk.id === 13) return "大防 — 挡下单次费用 3~5 的攻击，不赚费。";
  if (sk.id === 21) return "收 — 消耗 1 点数，挡下单次费用 6~7 的攻击。";
  if (sk.id === 22) return "青龙收 — 消耗 1 点数，专门挡下青龙波。";
  if (sk.id === 23) return "金龙收 — 消耗 1 点数，专门挡下金龙波。";
  if (sk.id === 15) return "吸 — 挡下 1~5 费攻击与免单，按总费用赚取 1 倍点数。";
  if (sk.id === 16) return "大吸 — 消耗 1 点数，挡下 1~5 费攻击与免单，按总费用赚取 2 倍点数。";
  if (sk.id === 19) return "摩擦 — 挡下 1~8 费攻击与免单，并赚取 1~5 费的费用。对手不出攻击时自损 1.5 生命。";
  if (sk.id === 20) return "大摩 — 挡下 1~12 费攻击，1~5 费赚 2 倍、6~8 费赚 1 倍。对手不出攻击时自损 2.5 生命。";
  if (sk.id === 17) return "拉 — 对手使出吸或大吸时，令其损失 1 或 2 生命。";
  if (sk.id === 18) return "大拉 — 消耗 1 点数，对手使出吸或大吸时，令其损失 2 或 4 生命。";
  return sk.name;
}

export function createSkillTile(sk, { disabled, reason, n } = {}) {
  const type = TYPE_META[sk.type];
  const button = document.createElement("button");
  button.type = "button";
  button.className = `skill skill-${sk.type.toLowerCase()}`;
  button.dataset.sid = String(sk.id);
  button.disabled = Boolean(disabled);
  button.setAttribute("aria-label", `${sk.name}，${costText(sk)}，${type.label}${n > 1 ? `，最多 ${n} 发` : ""}`);
  button.title = disabled ? `${sk.name} · ${reason || "当前不可用"}` : describeSkill(sk);

  const top = document.createElement("span");
  top.className = "skill-top";
  const id = document.createElement("span");
  id.className = "skill-id";
  id.textContent = sk.label;
  const cost = document.createElement("span");
  cost.className = "skill-cost";
  cost.textContent = costText(sk);
  top.append(id, cost);

  const name = document.createElement("span");
  name.className = "skill-name";
  name.textContent = sk.name;

  const meta = document.createElement("span");
  meta.className = "skill-meta";
  meta.textContent = metaText(sk);

  button.append(top, name, meta);
  return button;
}
