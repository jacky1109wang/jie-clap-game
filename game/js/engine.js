import { SKILLS } from "./skills.js";

export const HP_MIN = 1;
export const HP_MAX = 4;
export const PT_MAX = 20;
export const PT_MAX_OP1 = 30;
export const PT_MAX_OP2 = 40;
export const TK_MAX = Number.POSITIVE_INFINITY;

export function ptMaxFor(player) {
  const opGain = player?.opGain || 0;
  if (opGain >= 2) return PT_MAX_OP2;
  if (opGain >= 1) return PT_MAX_OP1;
  return PT_MAX;
}

export function createPlayer() {
  return { hp: 2, pt: 2, tk: 1, dead: false, opGain: 0, maxHp: 2 };
}

export function createGame() {
  return {
    players: [createPlayer(), createPlayer()],
    round: 0,
    over: false,
    winner: null,
  };
}

export function singleCost(sk) {
  if (sk.id === 14) return 1;
  return sk.cost || 0;
}

export function canAfford(player, sk, n = 1) {
  if (!sk || !Number.isInteger(n) || n < 1) return false;
  if (sk.cost > 0 && player.pt < sk.cost * n) return false;
  if (sk.ticket && player.tk < sk.ticket * n) return false;
  return true;
}

/** 多重攻击当前最多能打几发；非多重招式最多 1 发。 */
export function maxHits(player, sk) {
  if (!canAfford(player, sk, 1)) return 0;
  if (!sk.multi) return 1;
  const limits = [];
  if (sk.cost > 0) limits.push(Math.floor(player.pt / sk.cost));
  if (sk.ticket) limits.push(Math.floor(player.tk / sk.ticket));
  if (limits.length === 0) return 1;
  return Math.max(0, Math.min(...limits));
}

export function legalActions(player) {
  const actions = [];
  for (const sk of Object.values(SKILLS)) {
    const max = maxHits(player, sk);
    for (let n = 1; n <= max; n += 1) actions.push({ sid: sk.id, n });
  }
  return actions;
}

export function defValid(defSk, atkSk) {
  if (atkSk.unblockable) return false;
  if (!["NORM", "DRAIN", "COUNTER"].includes(defSk.type)) return false;
  if (defSk.type === "COUNTER") return false;
  if (defSk.defIds && defSk.defIds.includes(atkSk.id)) return true;
  if (defSk.defLo === undefined) return false;
  const sc = singleCost(atkSk);
  if (sc < defSk.defLo) return false;
  if (defSk.defHi !== undefined && sc > defSk.defHi) return false;
  if (atkSk.id === 14 && !defSk.defTicket) return false;
  return true;
}

export function computeDrain(defSk, atkSk, n) {
  if (defSk.type !== "DRAIN") return [0, 0];
  const sc = singleCost(atkSk);
  let ratio = 0;
  for (const [lo, hi, r] of defSk.drain || []) {
    if (sc >= lo && sc <= hi) {
      ratio = r;
      break;
    }
  }
  if (atkSk.id === 14) return [0, n * ratio];
  return [sc * n * ratio, 0];
}

export function resolveAtkVsAtk(sk0, n0, sk1, n1) {
  const c0 = singleCost(sk0);
  const c1 = singleCost(sk1);
  const pairs = Math.min(n0, n1);
  let d0 = 0;
  let d1 = 0;
  for (let i = 0; i < pairs; i += 1) {
    if (c0 > c1) d1 += (c0 - c1) * 0.5;
    else if (c1 > c0) d0 += (c1 - c0) * 0.5;
  }
  if (n0 > pairs) d1 += sk0.dmg * (n0 - pairs);
  if (n1 > pairs) d0 += sk1.dmg * (n1 - pairs);
  return [d0, d1];
}

export function resolveAtkVsDef(atkSk, n, defSk) {
  if (defValid(defSk, atkSk)) {
    if (defSk.rebound) {
      return { damage: 0, reflect: atkSk.dmg * n, points: 0, tickets: 0, blocked: true };
    }
    const [points, tickets] = computeDrain(defSk, atkSk, n);
    return { damage: 0, reflect: 0, points, tickets, blocked: true };
  }
  return { damage: atkSk.dmg * n, reflect: 0, points: 0, tickets: 0, blocked: false };
}

export function applyMove(player, sk, n) {
  if (sk.cost > 0) player.pt -= sk.cost * n;
  else if (sk.cost < 0) player.pt += (-sk.cost + (player.opGain || 0)) * n;
  if (sk.ticket) player.tk -= sk.ticket * n;
}

function clampResources(player) {
  player.pt = Math.max(0, Math.min(ptMaxFor(player), player.pt));
  player.tk = Math.max(0, player.tk);
}

/**
 * 同时结算双方的一手，直接改写 game。
 * action = { sid, n }，返回本回合的伤害、资源变化和特殊事件，供界面记录。
 */
export function runRound(game, action0, action1) {
  if (!game || game.over) throw new Error("对局已经结束");
  const sk0 = SKILLS[action0?.sid];
  const sk1 = SKILLS[action1?.sid];
  if (!sk0 || !sk1) throw new Error("无效的招式");
  if (!Number.isInteger(action0.n) || !Number.isInteger(action1.n)) throw new Error("发数必须是整数");

  const p0 = game.players[0];
  const p1 = game.players[1];
  if (!canAfford(p0, sk0, action0.n)) throw new Error("玩家资源不足");
  if (!canAfford(p1, sk1, action1.n)) throw new Error("AI 资源不足");
  if (action0.n > maxHits(p0, sk0)) throw new Error("玩家发数超过上限");
  if (action1.n > maxHits(p1, sk1)) throw new Error("AI 发数超过上限");

  const n0 = action0.n;
  const n1 = action1.n;
  const before = [
    { hp: p0.hp, pt: p0.pt, tk: p0.tk },
    { hp: p1.hp, pt: p1.pt, tk: p1.tk },
  ];

  game.round += 1;

  applyMove(p0, sk0, n0);
  applyMove(p1, sk1, n1);

  let dmg0 = 0;
  let dmg1 = 0;
  let pts0 = 0;
  let tix0 = 0;
  let pts1 = 0;
  let tix1 = 0;
  const events = [];

  // 拉 / 大拉：专门惩罚同一轮出吸 / 大吸的人。
  if (sk0.pull && sk1.type === "DRAIN") {
    const amount = sk1.id === 15 ? (sk0.big ? 2 : 1) : sk1.id === 16 ? (sk0.big ? 4 : 2) : 0;
    if (amount > 0) {
      dmg1 += amount;
      events.push({ type: "pull", target: 1, amount });
    }
  }
  if (sk1.pull && sk0.type === "DRAIN") {
    const amount = sk0.id === 15 ? (sk1.big ? 2 : 1) : sk0.id === 16 ? (sk1.big ? 4 : 2) : 0;
    if (amount > 0) {
      dmg0 += amount;
      events.push({ type: "pull", target: 0, amount });
    }
  }

  if (sk0.type === "ATK" && sk1.type === "ATK") {
    const [a, b] = resolveAtkVsAtk(sk0, n0, sk1, n1);
    dmg0 += a;
    dmg1 += b;
  } else if (sk0.type === "ATK" && ["NORM", "DRAIN", "COUNTER"].includes(sk1.type)) {
    const r = resolveAtkVsDef(sk0, n0, sk1);
    dmg1 += r.damage;
    dmg0 += r.reflect;
    pts1 += r.points;
    tix1 += r.tickets;
    if (r.blocked) events.push({ type: "blocked", defender: 1 });
    if (r.reflect > 0) events.push({ type: "rebound", target: 0, amount: r.reflect });
    if (r.points > 0 || r.tickets > 0) {
      events.push({ type: "drain", actor: 1, points: r.points, tickets: r.tickets });
    }
  } else if (sk1.type === "ATK" && ["NORM", "DRAIN", "COUNTER"].includes(sk0.type)) {
    const r = resolveAtkVsDef(sk1, n1, sk0);
    dmg0 += r.damage;
    dmg1 += r.reflect;
    pts0 += r.points;
    tix0 += r.tickets;
    if (r.blocked) events.push({ type: "blocked", defender: 0 });
    if (r.reflect > 0) events.push({ type: "rebound", target: 1, amount: r.reflect });
    if (r.points > 0 || r.tickets > 0) {
      events.push({ type: "drain", actor: 0, points: r.points, tickets: r.tickets });
    }
  } else if (sk0.type === "ATK" && sk1.type === "OP") {
    dmg1 += sk0.dmg * n0;
  } else if (sk1.type === "ATK" && sk0.type === "OP") {
    dmg0 += sk1.dmg * n1;
  }

  // 摩擦 / 大摩：只要对手没有出攻击，自己就会反噬。
  if (sk0.friction && sk1.type !== "ATK") {
    const amount = sk0.big ? 2.5 : 1.5;
    dmg0 += amount;
    events.push({ type: "friction", target: 0, amount });
  }
  if (sk1.friction && sk0.type !== "ATK") {
    const amount = sk1.big ? 2.5 : 1.5;
    dmg1 += amount;
    events.push({ type: "friction", target: 1, amount });
  }

  p0.hp -= dmg0;
  p1.hp -= dmg1;
  p0.pt += pts0;
  p0.tk += tix0;
  p1.pt += pts1;
  p1.tk += tix1;

  clampResources(p0);
  clampResources(p1);

  if (p0.hp <= 0) p0.dead = true;
  if (p1.hp <= 0) p1.dead = true;

  const after = [
    { hp: p0.hp, pt: p0.pt, tk: p0.tk },
    { hp: p1.hp, pt: p1.pt, tk: p1.tk },
  ];

  if (p0.dead && p1.dead) {
    game.over = true;
    game.winner = "draw";
  } else if (p0.dead) {
    game.over = true;
    game.winner = 1;
  } else if (p1.dead) {
    game.over = true;
    game.winner = 0;
  }

  return {
    round: game.round,
    damage: [dmg0, dmg1],
    before,
    after,
    events,
    over: game.over,
    winner: game.winner,
  };
}
