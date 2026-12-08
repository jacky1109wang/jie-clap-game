import { SKILLS } from "./skills.js";

const MAX_PROJECTILES = 10;
const TAU = Math.PI * 2;
const WAIT = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rand = (min, max) => min + Math.random() * (max - min);

function actionText(action) {
  const skill = SKILLS[action.sid];
  if (!skill) return "未知";
  return action.n > 1 ? `${skill.name} ×${action.n}` : skill.name;
}

function sideName(side) {
  return side === 0 ? "你" : "AI";
}

/**
 * 演武台动画导演。
 * 角色/面板是 DOM，技能效果是由 Web Animations API 驱动的 DOM 粒子层。
 */
export class BattleFX {
  constructor({ stage, layer, whiteout, caption, playerOrb, aiOrb, playerHud, aiHud }) {
    this.stage = stage;
    this.layer = layer;
    this.whiteout = whiteout;
    this.captionEl = caption;
    this.orbs = [playerOrb, aiOrb];
    this.huds = [playerHud, aiHud];
    this.captionTimer = null;
    this.effectNodes = new Set();
    this.timers = new Set();
    this.dragonTitleEnabled = Boolean(window.__JIE_DRAGON_TITLE_FX__);
    this.reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.canvasPointCache = null;
  }

  /* ------------------------------------------------------------------ */
  /* 基础工具                                                            */
  /* ------------------------------------------------------------------ */

  async wait(ms) {
    if (this.reduced) ms = Math.round(ms * 0.55);
    return WAIT(ms);
  }

  point(side, offsetX = 0, offsetY = 0) {
    const stageRect = this.stage.getBoundingClientRect();
    const rect = this.orbs[side].getBoundingClientRect();
    return {
      x: rect.left - stageRect.left + rect.width / 2 + offsetX,
      y: rect.top - stageRect.top + rect.height / 2 + offsetY,
    };
  }

  defensePoint(side) {
    const dir = side === 0 ? 1 : -1;
    return this.point(side, dir * 96, -3);
  }

  midPoint() {
    const a = this.point(0);
    const b = this.point(1);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 45 };
  }

  direction(side) {
    return side === 0 ? 1 : -1;
  }

  create(className, { x = 0, y = 0, html = "", style = {} } = {}) {
    const node = document.createElement("div");
    node.className = `fx-el ${className}`.trim();
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    for (const [key, value] of Object.entries(style)) {
      if (key.startsWith("--")) node.style.setProperty(key, value);
      else node.style[key] = value;
    }
    if (html) node.innerHTML = html;
    this.layer.append(node);
    this.effectNodes.add(node);
    return node;
  }

  remove(node) {
    this.effectNodes.delete(node);
    node?.remove();
  }

  animate(node, frames, options = {}) {
    const timing = {
      fill: "forwards",
      easing: "cubic-bezier(0.22, 0.8, 0.24, 1)",
      ...options,
    };
    if (this.reduced && timing.duration) timing.duration = Math.max(1, timing.duration * 0.55);
    if (this.reduced && timing.delay) timing.delay *= 0.55;
    const animation = node.animate(frames, timing);
    return animation.finished.catch(() => {}).then(() => animation);
  }

  async delayedRemove(node, delay = 0) {
    await this.wait(delay);
    this.remove(node);
  }

  async clearEffects() {
    for (const node of this.effectNodes) node.remove();
    this.effectNodes.clear();
    this.layer.replaceChildren();
    this.hideCaption();
    this.stage.classList.remove("is-quaking", "is-windy");
    document.querySelector("#screen-battle")?.classList.remove("is-quaking", "is-windy");
    this.huds.forEach((hud) => hud.classList.remove("is-hit", "is-trembling", "is-casting"));
  }

  reset() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.clearEffects();
    this.whiteout.style.visibility = "hidden";
    this.whiteout.style.opacity = "0";
  }

  /* ------------------------------------------------------------------ */
  /* 字幕 / 角色状态                                                     */
  /* ------------------------------------------------------------------ */

  caption(text, hold = 2200) {
    clearTimeout(this.captionTimer);
    this.captionEl.textContent = text;
    this.captionEl.classList.add("is-visible");
    this.captionTimer = setTimeout(() => {
      this.captionEl.classList.remove("is-visible");
    }, hold);
  }

  hideCaption() {
    clearTimeout(this.captionTimer);
    this.captionEl.classList.remove("is-visible");
  }

  label(side, text, sub = "") {
    const p = this.point(side, 0, -78);
    const node = this.create("fx-label", {
      x: p.x,
      y: p.y,
      html: sub ? `${text}<small>${sub}</small>` : text,
      style: { transform: "translate(-50%, -50%)" },
    });
    this.animate(
      node,
      [
        { opacity: 0, translate: "0 8px", scale: 0.94 },
        { opacity: 1, translate: "0 0", scale: 1, offset: 0.2 },
        { opacity: 1, translate: "0 -6px", scale: 1, offset: 0.7 },
        { opacity: 0, translate: "0 -18px", scale: 0.96 },
      ],
      { duration: 1250, easing: "ease-out" },
    ).then(() => this.remove(node));
  }

  async cast(side) {
    const hud = this.huds[side];
    hud.classList.remove("is-casting");
    void hud.offsetWidth;
    hud.classList.add("is-casting");
    WAIT(680).then(() => hud.classList.remove("is-casting"));
    const p = this.point(side);
    const ring = this.create("fx-cast-ring", {
      x: p.x,
      y: p.y,
      style: { "--fx-color": side === 0 ? "rgba(121,198,207,.7)" : "rgba(214,109,89,.7)" },
    });
    await this.animate(
      ring,
      [
        { opacity: 0.9, scale: 0.4 },
        { opacity: 0, scale: 2.5 },
      ],
      { duration: 520, easing: "ease-out" },
    );
    this.remove(ring);
  }

  async hit(side) {
    const hud = this.huds[side];
    hud.classList.remove("is-hit");
    void hud.offsetWidth;
    hud.classList.add("is-hit");
    WAIT(590).then(() => hud.classList.remove("is-hit"));
    const p = this.point(side);
    const flash = this.create("fx-clap-flash", { x: p.x, y: p.y, style: { scale: "2.2" } });
    await this.animate(
      flash,
      [
        { opacity: 1, scale: 0.5 },
        { opacity: 0, scale: 3.8 },
      ],
      { duration: 400, easing: "ease-out" },
    );
    this.remove(flash);
  }

  async tremble(side) {
    const hud = this.huds[side];
    hud.classList.remove("is-trembling");
    void hud.offsetWidth;
    hud.classList.add("is-trembling");
    WAIT(560).then(() => hud.classList.remove("is-trembling"));
    await this.wait(500);
  }

  /* ------------------------------------------------------------------ */
  /* 通用飞行动画                                                        */
  /* ------------------------------------------------------------------ */

  async fly(className, start, end, {
    duration = 300,
    delay = 0,
    arc = 0,
    spin = 0,
    scaleFrom = 0.75,
    scaleTo = 1,
    rotate = null,
    opacity = 1,
  } = {}) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const angle = rotate ?? (Math.atan2(dy, dx) * 180) / Math.PI;
    const node = this.create(className, { x: start.x, y: start.y });
    const frames = [
      { opacity: 0, translate: "0 0", scale: scaleFrom, rotate: `${angle}deg` },
      { opacity, translate: `${dx * 0.04}px ${dy * 0.04}px`, scale: 1, offset: 0.08 },
      {
        opacity,
        translate: `${dx * 0.55}px ${dy * 0.55 - arc}px`,
        rotate: `${angle + spin * 0.5}deg`,
        offset: 0.56,
      },
      { opacity: 1, translate: `${dx}px ${dy}px`, scale: scaleTo, rotate: `${angle + spin}deg` },
    ];
    await this.animate(node, frames, {
      duration,
      delay,
      easing: "cubic-bezier(0.16, 0.7, 0.3, 1)",
    });
    node.remove();
    this.effectNodes.delete(node);
    return { x: end.x, y: end.y };
  }

  /* ------------------------------------------------------------------ */
  /* 技能：枪 / 电波 / 致命 / 地波 / 片波 / 派波 / 气波 / 龙 / 免单      */
  /* ------------------------------------------------------------------ */

  async gun(side, n, target) {
    const count = clamp(n, 1, MAX_PROJECTILES);
    const caster = this.point(side);
    const dir = this.direction(side);
    const angle = (Math.atan2(target.y - caster.y, target.x - caster.x) * 180) / Math.PI;
    const muzzle = {
      x: caster.x + Math.cos((angle * Math.PI) / 180) * 60,
      y: caster.y + Math.sin((angle * Math.PI) / 180) * 60,
    };

    const pistol = this.create("fx-pistol", {
      x: caster.x + dir * 48,
      y: caster.y - 12,
      html: `<svg viewBox="0 0 54 32" aria-hidden="true">
        <path d="M4 7h34l8 6v6H25l-6 10H10l6-10H4z" fill="currentColor"/>
        <path d="M37 8h11v6H37z" fill="#fff8e7" opacity=".55"/>
        <circle cx="13" cy="17" r="3.2" fill="#0b0d12" opacity=".62"/>
      </svg>`,
      style: { transformOrigin: "12px 50%" },
    });
    pistol.style.rotate = `${angle}deg`;
    pistol.style.scale = side === 1 ? "1 -1" : "1 1";

    await this.animate(
      pistol,
      [
        { opacity: 0, translate: "0 14px", rotate: `${angle + 38}deg` },
        { opacity: 1, translate: "0 0", rotate: `${angle}deg` },
      ],
      { duration: 240, easing: "ease-out" },
    );

    const shots = [];
    for (let i = 0; i < count; i += 1) {
      const spread = rand(-5, 5);
      const start = { x: muzzle.x + rand(-3, 3), y: muzzle.y + spread };
      const end = { x: target.x + rand(-12, 12), y: target.y + rand(-22, 22) };
      const flash = this.create("fx-muzzle", { x: muzzle.x, y: muzzle.y });
      this.animate(
        flash,
        [{ opacity: 1, scale: 0.7 }, { opacity: 0, scale: 1.6 }],
        { duration: 180, delay: i * 90, easing: "ease-out" },
      ).then(() => this.remove(flash));
      shots.push(this.fly("fx-bullet", start, end, {
        duration: 380,
        delay: i * 90,
        arc: rand(-8, 8),
        scaleFrom: 0.65,
      }));
    }

    await Promise.all(shots);
    await this.wait(80);
    await this.animate(pistol, [{ opacity: 1 }, { opacity: 0, translate: "0 10px" }], { duration: 180 });
    this.remove(pistol);
    return true;
  }

  async lightning(side, n, target) {
    const count = clamp(n, 1, MAX_PROJECTILES);
    const caster = this.point(side);
    await this.cast(side);
    const jobs = [];
    for (let i = 0; i < count; i += 1) {
      const start = {
        x: caster.x + rand(-18, 18),
        y: caster.y + rand(-28, 28),
      };
      const end = {
        x: target.x + rand(-14, 14),
        y: target.y + rand(-24, 24),
      };
      const node = this.create("fx-lightning", { x: start.x, y: start.y });
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      jobs.push(this.animate(
        node,
        [
          { opacity: 0, translate: "0 0", scale: 0.3 },
          { opacity: 1, translate: `${dx * 0.03}px ${dy * 0.03}px`, scale: 0.95, offset: 0.12 },
          {
            opacity: 1,
            translate: `${dx * 0.48}px ${dy * 0.48 + rand(-48, 48)}px`,
            scale: 1.2,
            offset: 0.55,
          },
          { opacity: 1, translate: `${dx}px ${dy}px`, scale: 0.9 },
        ],
        { duration: 500 + rand(0, 100), delay: i * 92, easing: "cubic-bezier(0.2,0.7,0.3,1)" },
      ).then(() => node.remove()));
    }
    await Promise.all(jobs);
    return true;
  }

  async slash(side, target) {
    const caster = this.point(side);
    const angle = (Math.atan2(target.y - caster.y, target.x - caster.x) * 180) / Math.PI;
    const node = this.create("fx-slash", {
      x: caster.x,
      y: caster.y,
      html: `<svg viewBox="0 0 160 300" aria-hidden="true">
        <defs>
          <linearGradient id="slash-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff6ed" stop-opacity=".95"/>
            <stop offset=".38" stop-color="#ef6b58" stop-opacity=".9"/>
            <stop offset="1" stop-color="#9b1d22" stop-opacity=".1"/>
          </linearGradient>
        </defs>
        <path d="M48 6 C135 62 138 232 48 294 C98 218 98 83 48 6Z" fill="url(#slash-red)"/>
        <path d="M38 16 C108 72 112 220 38 280" fill="none" stroke="#fff" stroke-width="2" opacity=".75"/>
      </svg>`,
      style: { rotate: `${angle + 12}deg` },
    });
    const dx = target.x - caster.x;
    const dy = target.y - caster.y;
    await this.animate(
      node,
      [
        { opacity: 0, translate: "0 0", scale: 0.4, rotate: `${angle + 38}deg` },
        { opacity: 1, translate: `${dx * 0.28}px ${dy * 0.28}px`, scale: 1.1, offset: 0.3 },
        { opacity: 1, translate: `${dx * 0.72}px ${dy * 0.72}px`, scale: 1.22, offset: 0.7 },
        { opacity: 0, translate: `${dx}px ${dy}px`, scale: 1.3, rotate: `${angle - 12}deg` },
      ],
      { duration: 820, easing: "cubic-bezier(0.2,0.75,0.3,1)" },
    );
    this.remove(node);
    return true;
  }

  async quake(side, target) {
    const screen = document.querySelector("#screen-battle");
    const caster = this.point(side);
    const dash = this.create("fx-shockwave", { x: caster.x, y: caster.y + 80 });
    this.animate(dash, [{ opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1.4 }], { duration: 260 });
    screen.classList.remove("is-quaking");
    void screen.offsetWidth;
    screen.classList.add("is-quaking");
    await this.wait(620);
    screen.classList.remove("is-quaking");
    const cracks = [];
    for (let i = 0; i < 5; i += 1) {
      const y = this.stage.clientHeight * (0.7 + rand(-0.08, 0.16));
      const line = this.create("fx-crack", {
        x: this.stage.clientWidth * rand(0.1, 0.4),
        y,
        style: { width: `${rand(90, 260)}px` },
      });
      cracks.push(this.animate(line, [
        { opacity: 0, translate: "0 0", scaleX: 0.1 },
        { opacity: 0.9, translate: "0 0", scaleX: 1 },
        { opacity: 0, translate: `${rand(-20, 20)}px 0`, scaleX: 1.1 },
      ], { duration: 520, delay: i * 50 }).then(() => this.remove(line)));
    }
    await Promise.all(cracks);
    this.remove(dash);
    return true;
  }

  async shards(side, target) {
    const caster = this.point(side);
    const jobs = [];
    for (let i = 0; i < 28; i += 1) {
      const start = { x: caster.x + rand(-24, 24), y: caster.y + rand(-58, 58) };
      const spread = rand(-100, 100);
      const end = {
        x: target.x + rand(-34, 34),
        y: target.y + rand(-72, 72) + spread * 0.35,
      };
      jobs.push(this.fly("fx-shard", start, end, {
        duration: 560 + rand(0, 160),
        delay: i * 18,
        arc: rand(-75, 75),
        spin: rand(220, 620),
        scaleFrom: 0.45,
      }));
    }
    await Promise.all(jobs);
    return true;
  }

  async wind(side, target, power = 1) {
    const dir = this.direction(side);
    const stage = this.stage;
    const screen = document.querySelector("#screen-battle");
    const count = power > 1 ? 32 : 18;
    const strength = power > 1 ? 26 : 12;
    screen.classList.add("is-windy");
    const jobs = [];
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    for (let i = 0; i < count; i += 1) {
      const y = rand(height * 0.14, height * 0.86);
      const startX = side === 0 ? -rand(30, width * 0.42) : width + rand(30, width * 0.42);
      const travel = width * rand(0.8, 1.25);
      const node = this.create("fx-wind-line", {
        x: startX,
        y,
        style: { width: `${rand(110, 330) * (power > 1 ? 1.55 : 1)}px`, opacity: 0 },
      });
      jobs.push(this.animate(
        node,
        [
          { opacity: 0, translate: "0 0", scaleX: 0.35 },
          { opacity: rand(0.4, 0.9), translate: `${dir * travel * 0.45}px ${rand(-14, 14)}px`, scaleX: 1, offset: 0.45 },
          { opacity: 0, translate: `${dir * travel}px ${rand(-28, 28)}px`, scaleX: 1.5 },
        ],
        { duration: power > 1 ? rand(800, 1100) : rand(560, 760), delay: i * 24, easing: "ease-in-out" },
      ).then(() => this.remove(node)));
    }

    const stageAnim = stage.animate(
      [
        { transform: "translateX(0)" },
        { transform: `translateX(${dir * strength}px)`, offset: 0.38 },
        { transform: `translateX(${dir * strength * 0.4}px)`, offset: 0.7 },
        { transform: "translateX(0)" },
      ],
      { duration: power > 1 ? 1000 : 720, easing: "ease-in-out" },
    );
    const screenAnim = screen.animate(
      [
        { transform: "translateX(0) skewX(0deg)" },
        { transform: `translateX(${dir * (power > 1 ? 9 : 4)}px) skewX(${dir * (power > 1 ? -0.35 : -0.15)}deg)`, offset: 0.38 },
        { transform: "translateX(0) skewX(0deg)" },
      ],
      { duration: power > 1 ? 1000 : 720, easing: "ease-in-out" },
    );
    await Promise.all([
      ...jobs,
      stageAnim.finished.catch(() => {}),
      screenAnim.finished.catch(() => {}),
    ]);
    screen.classList.remove("is-windy");
    return true;
  }

  async showDragonTitle(skillId, blocked) {
    if (!this.dragonTitleEnabled) return;
    const name = skillId === 8 ? "青龍波" : "金龍波";
    const tone = skillId === 8 ? "cyan" : "gold";
    const title = document.createElement("div");
    title.className = "fx-dragon-name";
    title.dataset.dragon = tone;
    for (let i = 0; i < name.length; i += 1) {
      const ch = document.createElement("span");
      ch.className = "fx-dragon-char";
      ch.textContent = name[i];
      ch.style.setProperty("--i", String(i));
      title.append(ch);
    }
    const burst = document.createElement("span");
    burst.className = "fx-dragon-title-burst";
    title.prepend(burst);
    this.layer.append(title);
    this.effectNodes.add(title);
    void title.offsetWidth;
    title.classList.add("is-active");
    if (blocked) {
      await this.wait(720);
      title.classList.add("is-shattered");
      const chars = [...title.querySelectorAll(".fx-dragon-char")];
      for (let c = 0; c < chars.length; c += 1) {
        for (let i = 0; i < 5; i += 1) {
          const shard = document.createElement("i");
          shard.className = "fx-dragon-shard";
          shard.style.setProperty("--sx", `${(Math.random() * 2 - 1) * 150}px`);
          shard.style.setProperty("--sy", `${-30 - Math.random() * 100}px`);
          shard.style.setProperty("--sr", `${(Math.random() * 2 - 1) * 260}deg`);
          shard.style.left = `${18 + c * 32 + Math.random() * 8}%`;
          shard.style.animationDelay = `${i * 18}ms`;
          title.append(shard);
        }
      }
      await this.wait(620);
      this.remove(title);
      return;
    }
    await this.wait(1080);
    title.classList.add("is-fading");
    await this.wait(430);
    this.remove(title);
  }

  async dragon(side, target, { gold = false, big = false } = {}) {
    const start = this.point(side, this.direction(side) * 38, -20);
    const end = { ...target };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lift = big ? 145 : 110;
    const mid = { x: start.x + dx * 0.52, y: (start.y + end.y) / 2 };
    const path = [
      `M ${start.x} ${start.y}`,
      `C ${start.x + dx * 0.2} ${start.y - lift}, ${start.x + dx * 0.4} ${end.y + lift * 0.5}, ${mid.x} ${mid.y}`,
      `C ${start.x + dx * 0.66} ${start.y - lift * 0.25}, ${start.x + dx * 0.86} ${end.y + lift * 0.4}, ${end.x} ${end.y}`,
    ].join(" ");
    const color = gold ? "#ffd27a" : "#7ae3df";
    const group = document.createElement("div");
    group.className = "fx-dragon-group";
    group.style.setProperty("--dragon-color", color);
    this.layer.append(group);
    this.effectNodes.add(group);

    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    const body = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    body.setAttribute("class", "fx-dragon-body");
    body.setAttribute("viewBox", `0 0 ${width} ${height}`);
    body.innerHTML = `
      <path class="fx-dragon-body-glow" d="${path}" fill="none" stroke="${color}" stroke-width="${big ? 30 : 20}" stroke-linecap="round" opacity=".22"/>
      <path class="fx-dragon-body-line" d="${path}" fill="none" stroke="${color}" stroke-width="${big ? 11 : 7}" stroke-linecap="round"/>
      <path class="fx-dragon-body-core" d="${path}" fill="none" stroke="#f2ffff" stroke-width="${big ? 3 : 2}" stroke-linecap="round" opacity=".55"/>
    `;
    group.append(body);
    const bodyLine = body.querySelector(".fx-dragon-body-line");
    const bodyGlow = body.querySelector(".fx-dragon-body-glow");
    const bodyCore = body.querySelector(".fx-dragon-body-core");
    const pathLength = bodyLine.getTotalLength();
    for (const line of [bodyLine, bodyGlow, bodyCore]) {
      line.style.strokeDasharray = `${pathLength}`;
      line.style.strokeDashoffset = `${pathLength}`;
    }
    const bodyAnimations = [bodyLine, bodyGlow, bodyCore].map((line) => this.animate(
      line,
      [{ strokeDashoffset: pathLength }, { strokeDashoffset: 0 }],
      { duration: gold ? 1080 : 880, easing: "cubic-bezier(0.16,0.7,0.3,1)" },
    ));

    const segments = [];
    const head = document.createElement("div");
    head.className = `fx-el fx-dragon-head${big ? " is-big" : ""}`;
    head.style.offsetPath = `path("${path}")`;
    head.style.offsetDistance = "0%";
    head.style.setProperty("--dragon-color", color);
    head.innerHTML = `
      <svg class="fx-dragon-head-art" viewBox="0 0 84 60" aria-hidden="true">
        <path d="M8 32 C12 18 28 8 46 12 L62 16 L78 22 L62 26 L68 38 L52 34 L38 52 L34 36 L16 42 Z" fill="currentColor"/>
        <path d="M49 14 L57 1 L54 17" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M61 17 L80 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/>
        <path d="M44 28 C51 34 59 34 67 29" fill="none" stroke="#061013" stroke-width="2" stroke-linecap="round" opacity=".65"/>
        <circle cx="54" cy="23" r="3.2" fill="#061013"/>
        <path d="M70 25 L84 23 M70 28 L83 31" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>
      </svg>`;
    group.append(head);
    const headAnimation = this.animate(head, [
      { offsetDistance: "0%", opacity: 0, scale: 0.4 },
      { offsetDistance: "6%", opacity: 1, scale: 1, offset: 0.1 },
      { offsetDistance: "96%", opacity: 1, scale: 1 },
      { offsetDistance: "100%", opacity: 0, scale: 0.7 },
    ], {
      duration: gold ? 1120 : 920,
      easing: "cubic-bezier(0.16,0.7,0.3,1)",
    });

    const count = big ? 23 : 19;
    const base = big ? 58 : 42;
    for (let i = 0; i < count; i += 1) {
      const size = Math.max(13, base - i * (big ? 1.8 : 1.35));
      const seg = document.createElement("div");
      seg.className = "fx-el fx-dragon-seg";
      seg.style.setProperty("--size", `${size}px`);
      seg.style.setProperty("--dragon-color", color);
      seg.style.setProperty("--seg-opacity", gold ? "0.92" : "0.82");
      seg.style.offsetPath = `path("${path}")`;
      seg.style.offsetDistance = "0%";
      group.append(seg);
      const duration = gold ? 1120 : 920;
      segments.push(this.animate(
        seg,
        [
          { offsetDistance: "0%", opacity: 0, scale: 0.3 },
          { offsetDistance: "6%", opacity: gold ? 0.95 : 0.85, scale: 1, offset: 0.12 },
          { offsetDistance: "94%", opacity: gold ? 0.95 : 0.85, scale: 1 },
          { offsetDistance: "100%", opacity: 0, scale: 0.55 },
        ],
        {
          duration,
          delay: i * (gold ? 44 : 38) + 40,
          easing: "cubic-bezier(0.16,0.7,0.3,1)",
        },
      ));
    }

    await Promise.all([headAnimation, ...bodyAnimations, ...segments]);
    await this.wait(120);
    const fade = this.animate(group, [{ opacity: 1 }, { opacity: 0 }], { duration: 320 });
    await fade;
    this.remove(group);
    return group;
  }

  async knives(side, n, target) {
    const count = clamp(n, 1, MAX_PROJECTILES);
    const jobs = [];
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, TAU);
      const radius = rand(82, 170);
      const start = {
        x: target.x + Math.cos(angle) * radius,
        y: target.y + Math.sin(angle) * radius * 0.7,
      };
      const end = {
        x: target.x + rand(-20, 20),
        y: target.y + rand(-24, 24),
      };
      jobs.push(this.fly("fx-knife", start, end, {
        duration: 330,
        delay: i * 75 + 200,
        arc: rand(-24, 24),
        spin: rand(160, 380),
        scaleFrom: 0.4,
      }));
    }
    await Promise.all(jobs);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* 防御 / 吸费 / 拉 / 摩擦 / 结                                        */
  /* ------------------------------------------------------------------ */

  spawnDefense(side, kind, { big = false } = {}) {
    const point = this.defensePoint(side);
    let node;
    if (kind === "mirror") {
      node = this.create("fx-mirror", { x: point.x, y: point.y });
    } else if (kind === "seal") {
      node = this.create("fx-seal-collect", { x: point.x, y: point.y });
      node.textContent = "收";
    } else if (kind === "vortex") {
      node = this.create(`fx-vortex${big ? " is-fast" : ""}`, { x: point.x, y: point.y });
    } else {
      node = this.create(`fx-shield${big ? " is-big" : ""}`, { x: point.x, y: point.y });
    }
    node.style.opacity = "0";
    const entry = this.animate(
      node,
      [
        { opacity: 0, scale: 0.35 },
        { opacity: 1, scale: 1.06, offset: 0.72 },
        { opacity: 1, scale: 1 },
      ],
      { duration: 190, easing: "ease-out" },
    );
    return { node, point, kind, big, entry, active: true };
  }

  async fadeDefense(def, delay = 0) {
    if (!def?.active) return;
    def.active = false;
    await this.wait(delay);
    await this.animate(def.node, [{ opacity: 1 }, { opacity: 0, scale: 0.88 }], { duration: 220 });
    this.remove(def.node);
  }

  async blockDefense(def) {
    if (!def?.active) return;
    def.node.animate(
      [
        { filter: "brightness(1)" },
        { filter: "brightness(1.8) drop-shadow(0 0 18px rgba(230,188,120,.7))", offset: 0.3 },
        { filter: "brightness(1)" },
      ],
      { duration: 330, easing: "ease-out" },
    );
    await this.wait(180);
  }

  async shatterDefense(def) {
    if (!def?.active) return;
    def.active = false;
    const rect = def.node.getBoundingClientRect();
    const stageRect = this.stage.getBoundingClientRect();
    const cx = rect.left - stageRect.left + rect.width / 2;
    const cy = rect.top - stageRect.top + rect.height / 2;
    def.node.style.visibility = "hidden";
    const jobs = [];
    for (let i = 0; i < 9; i += 1) {
      const shard = this.create("fx-shield-shard", {
        x: cx + rand(-18, 18),
        y: cy + rand(-26, 26),
        style: { rotate: `${rand(0, 360)}deg` },
      });
      jobs.push(this.animate(
        shard,
        [
          { opacity: 1, translate: "0 0", rotate: `${rand(0, 120)}deg`, scale: 1 },
          {
            opacity: 0,
            translate: `${rand(-80, 80)}px ${rand(-40, 100)}px`,
            rotate: `${rand(180, 620)}deg`,
            scale: 0.45,
          },
        ],
        { duration: rand(380, 620), delay: rand(0, 90), easing: "cubic-bezier(.2,.7,.3,1)" },
      ).then(() => this.remove(shard)));
    }
    this.remove(def.node);
    await Promise.all(jobs);
  }

  async absorb(def, drainEvent, big) {
    if (!def?.active) return;
    def.active = false;
    const point = def.point;
    const orb = this.create("fx-absorb-orb", { x: point.x, y: point.y });
    const time = big ? 300 : 560;
    await this.animate(
      orb,
      [
        { opacity: 0, scale: 0.4 },
        { opacity: 1, scale: 1.2, offset: 0.2 },
        { opacity: 0.9, translate: "0 -82px", scale: 0.5 },
        { opacity: 0, translate: "0 -112px", scale: 0.2 },
      ],
      { duration: time, easing: "ease-in-out" },
    );
    this.remove(orb);
    const gain = [];
    if (drainEvent?.points) gain.push(`+${drainEvent.points} 点`);
    if (drainEvent?.tickets) gain.push(`+${drainEvent.tickets} 免单`);
    if (gain.length) {
      const label = this.create("fx-gain", {
        x: point.x,
        y: point.y - 24,
        html: gain.join(" / "),
        style: { transform: "translate(-50%, -50%)" },
      });
      this.animate(label, [
        { opacity: 0, translate: "0 8px" },
        { opacity: 1, translate: "0 0", offset: 0.25 },
        { opacity: 0, translate: "0 -28px" },
      ], { duration: 1000, easing: "ease-out" }).then(() => this.remove(label));
    }
    await this.animate(def.node, [
      { opacity: 1, scale: 1 },
      { opacity: 0, scale: 0.35 },
    ], { duration: 260 });
    this.remove(def.node);
  }

  async collect(def, type, power) {
    if (!def?.active) return;
    def.active = false;
    const p = def.point;
    if (type === "wind") {
      const jobs = [];
      for (let i = 0; i < 9; i += 1) {
        const line = this.create("fx-wind-line", {
          x: p.x + rand(-60, 60),
          y: p.y + rand(-60, 60),
          style: { width: `${rand(50, 130)}px`, opacity: 0.6, rotate: `${rand(-50, 50)}deg` },
        });
        jobs.push(this.animate(line, [
          { opacity: 0, translate: "0 0", scaleX: 0.4 },
          { opacity: 0.6, translate: `${rand(-30, 30)}px ${rand(-30, 30)}px`, scaleX: 1 },
          { opacity: 0, translate: "0 0", scaleX: 0.1 },
        ], { duration: 500 + power * 100, delay: i * 20 }).then(() => this.remove(line)));
      }
      await Promise.all(jobs);
    } else {
      const mini = this.create("fx-seal-collect", {
        x: p.x,
        y: p.y,
        style: { scale: "0.55", opacity: 0.75 },
      });
      mini.textContent = type === "gold" ? "龙" : "龙";
      const small = this.create("fx-dragon-seg", {
        x: p.x,
        y: p.y,
        style: {
          "--size": "32px",
          "--dragon-color": type === "gold" ? "#f4c76f" : "#73d7d4",
          "--seg-opacity": "0.7",
          opacity: 0.7,
        },
      });
      await this.animate(small, [
        { opacity: 0.8, scale: 0.9, rotate: "0deg" },
        { opacity: 0.6, scale: 0.5, rotate: "180deg" },
        { opacity: 0, scale: 0.04, rotate: "540deg" },
      ], { duration: 800, easing: "cubic-bezier(.3,.7,.3,1)" });
      this.remove(small);
      this.remove(mini);
    }
    await this.animate(def.node, [
      { opacity: 1, scale: 1 },
      { opacity: 0, scale: 1.35 },
    ], { duration: 300 });
    this.remove(def.node);
  }

  async reflect(def, attackerSide, attackSkill, n) {
    const point = def?.point || this.defensePoint(1 - attackerSide);
    if (def?.active) {
      def.active = false;
      def.node.animate(
        [
          { filter: "brightness(1)" },
          { filter: "brightness(2.2)", offset: 0.25 },
          { filter: "brightness(1)" },
        ],
        { duration: 450 },
      );
    }
    const count = clamp(n, 1, MAX_PROJECTILES);
    if (attackSkill.id === 1) {
      const jobs = [];
      for (let i = 0; i < count; i += 1) {
        jobs.push(this.fly("fx-bullet", point, this.point(attackerSide), {
          duration: 260,
          delay: i * 45,
          arc: rand(-10, 10),
          scaleFrom: 0.8,
        }));
      }
      await Promise.all(jobs);
    } else {
      const jobs = [];
      for (let i = 0; i < count; i += 1) {
        jobs.push(this.fly("fx-knife", point, this.point(attackerSide), {
          duration: 280,
          delay: i * 50,
          spin: rand(240, 480),
        }));
      }
      await Promise.all(jobs);
    }
    if (def) await this.fadeDefense(def, 180);
  }

  async pull(counterSide, targetSide, big) {
    const from = this.point(counterSide, this.direction(counterSide) * 34);
    const to = this.point(targetSide);
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 60 };
    const path = `M ${from.x} ${from.y} Q ${mid.x} ${mid.y} ${to.x} ${to.y}`;
    const color = big ? "rgba(230,188,120,.85)" : "rgba(121,198,207,.65)";
    const node = this.create("fx-pull-chain", {
      x: 0,
      y: 0,
      html: `<svg width="${this.stage.clientWidth}" height="${this.stage.clientHeight}" viewBox="0 0 ${this.stage.clientWidth} ${this.stage.clientHeight}"><path d="${path}" fill="none" stroke="${color}" stroke-width="${big ? 3 : 1.5}" stroke-dasharray="7 7"/></svg>`,
    });
    await this.animate(node, [
      { opacity: 0, scale: 0.94 },
      { opacity: 1, scale: 1, offset: 0.2 },
      { opacity: 0, scale: 1.04 },
    ], { duration: 640, easing: "ease-out" });
    this.remove(node);
    await this.tremble(targetSide);
  }

  async clapHands(side, big = false) {
    const p = this.point(side, this.direction(side) * 92, -44);
    const scale = big ? 1.45 : 0.9;
    const makeHand = (y, rotation) => {
      const node = this.create("fx-hand", {
        x: p.x,
        y,
        style: { rotate: rotation, scale: String(scale) },
      });
      node.innerHTML = '<span class="fx-palm"></span><i class="fx-finger"></i><i class="fx-finger"></i><i class="fx-finger"></i><i class="fx-finger"></i><i class="fx-thumb"></i>';
      return node;
    };
    const top = makeHand(p.y - 42 * scale, "180deg");
    const bottom = makeHand(p.y + 42 * scale, "0deg");

    const entry = [top, bottom].map((node) => this.animate(node, [
      { opacity: 0, scale: 0.5 },
      { opacity: 1, scale, offset: 0.3 },
    ], { duration: 220, easing: "ease-out" }));
    await Promise.all(entry);
    await Promise.all([
      this.animate(top, [
        { translate: "0 -4px" },
        { translate: "0 82px", offset: 0.32 },
        { translate: "0 8px", offset: 0.48 },
        { translate: "0 82px", offset: 0.7 },
        { translate: "0 0" },
      ], { duration: big ? 760 : 600, easing: "ease-in-out" }),
      this.animate(bottom, [
        { translate: "0 4px" },
        { translate: "0 -82px", offset: 0.32 },
        { translate: "0 -8px", offset: 0.48 },
        { translate: "0 -82px", offset: 0.7 },
        { translate: "0 0" },
      ], { duration: big ? 760 : 600, easing: "ease-in-out" }),
    ]);
    const flash = this.create("fx-clap-flash", { x: p.x, y: p.y });
    this.animate(flash, [
      { opacity: 1, scale: 0.6 },
      { opacity: 0, scale: 2.8 },
    ], { duration: 330 }).then(() => this.remove(flash));
    await this.wait(140);
    this.remove(top);
    this.remove(bottom);
    await this.wait(100);
  }

  async charge(side, gain = 1) {
    const p = this.point(side, 0, -52);
    const node = this.create("fx-seal-collect", {
      x: p.x,
      y: p.y,
      style: { scale: "0.8" },
    });
    node.textContent = "结";
    await this.animate(node, [
      { opacity: 0, scale: 0.2, rotate: "0deg" },
      { opacity: 1, scale: 1.1, rotate: "0deg", offset: 0.35 },
      { opacity: 1, scale: 1, rotate: "180deg", offset: 0.7 },
      { opacity: 0, scale: 1.3, rotate: "360deg" },
    ], { duration: 620, easing: "ease-out" });
    this.remove(node);
    const label = this.create("fx-gain", {
      x: p.x + 22,
      y: p.y - 10,
      html: `+${gain} 点`,
      style: { transform: "translate(-50%,-50%)", color: "var(--gold)" },
    });
    this.animate(label, [
      { opacity: 0, translate: "0 4px" },
      { opacity: 1, translate: "0 -6px", offset: 0.3 },
      { opacity: 0, translate: "0 -28px" },
    ], { duration: 900, easing: "ease-out" }).then(() => this.remove(label));
  }

  async clash(point) {
    const ring = this.create("fx-shockwave", { x: point.x, y: point.y });
    this.animate(ring, [
      { opacity: 0, scale: 0.2 },
      { opacity: 1, scale: 1.7, offset: 0.2 },
      { opacity: 0, scale: 3.2 },
    ], { duration: 620, easing: "ease-out" }).then(() => this.remove(ring));
    const jobs = [];
    for (let i = 0; i < 14; i += 1) {
      const angle = rand(0, TAU);
      const dist = rand(50, 170);
      const node = this.create("fx-shard", { x: point.x, y: point.y });
      jobs.push(this.animate(node, [
        { opacity: 1, translate: "0 0", scale: 1 },
        { opacity: 0, translate: `${Math.cos(angle) * dist}px ${Math.sin(angle) * dist}px`, scale: 0.2 },
      ], { duration: rand(380, 620), delay: rand(0, 60) }).then(() => this.remove(node)));
    }
    await Promise.all(jobs);
    await this.wait(160);
  }

  /* ------------------------------------------------------------------ */
  /* 世界末日                                                            */
  /* ------------------------------------------------------------------ */

  async playNuke(side) {
    this.caption("世界末日 · 终结", 3600);
    this.label(side, "世界末日", "WORLD END");
    const caster = this.point(side);
    const center = { x: this.stage.clientWidth / 2, y: this.stage.clientHeight * 0.48 };
    await this.cast(side);

    for (let i = 0; i < 3; i += 1) {
      const ring = this.create("fx-shockwave", { x: caster.x, y: caster.y, style: { scale: "0.3" } });
      this.animate(ring, [
        { opacity: 0.8, scale: 0.2 },
        { opacity: 0, scale: 3 },
      ], { duration: 700, delay: i * 100, easing: "ease-out" }).then(() => this.remove(ring));
    }
    await this.wait(450);

    const mushroom = this.create("fx-mushroom", { x: center.x, y: center.y + 80 });
    mushroom.innerHTML = `
      <span class="fx-mush-stem"></span>
      <span class="fx-mush-cap"></span>
      <span class="fx-mush-puff" style="width:120px;height:90px;left:-18px;top:48px"></span>
      <span class="fx-mush-puff" style="width:95px;height:78px;right:-14px;top:64px"></span>
      <span class="fx-mush-puff" style="width:80px;height:62px;left:32px;top:10px"></span>
      <span class="fx-mush-puff" style="width:65px;height:58px;right:20px;top:0"></span>
    `;
    mushroom.style.opacity = "0";
    this.animate(mushroom, [
      { opacity: 0, scale: 0.15, translate: "0 60px" },
      { opacity: 1, scale: 0.75, translate: "0 12px", offset: 0.42 },
      { opacity: 1, scale: 1.04, translate: "0 0", offset: 0.8 },
      { opacity: 0.9, scale: 1.12, translate: "0 -12px" },
    ], { duration: 1900, easing: "cubic-bezier(0.15,0.7,0.2,1)" });

    await this.wait(520);
    const screen = document.querySelector("#screen-battle");
    screen.classList.remove("is-quaking");
    void screen.offsetWidth;
    screen.classList.add("is-quaking");
    await this.wait(780);
    screen.classList.remove("is-quaking");

    const shock = this.create("fx-shockwave", { x: center.x, y: center.y + 70, style: { scale: "1" } });
    this.animate(shock, [
      { opacity: 1, scale: 0.5 },
      { opacity: 0, scale: 8 },
    ], { duration: 1000, easing: "ease-out" }).then(() => this.remove(shock));

    this.whiteout.style.visibility = "visible";
    this.whiteout.style.opacity = "0";
    await this.animate(this.whiteout, [
      { opacity: 0 },
      { opacity: 1 },
    ], { duration: 700, easing: "ease-in-out" });
    this.whiteout.style.opacity = "1";
    // 白场完全亮起后立刻收掉蘑菇云，避免它在白场/留样盒切换时停在屏幕中央。
    this.remove(mushroom);
    await this.wait(250);
    return { heldWhiteout: true, nuke: true };
  }

  async releaseWhiteout(duration = 900) {
    await this.animate(this.whiteout, [
      { opacity: 1 },
      { opacity: 0 },
    ], { duration, easing: "cubic-bezier(0.4,0,0.2,1)" });
    this.whiteout.style.opacity = "0";
    this.whiteout.style.visibility = "hidden";
  }

  /* ------------------------------------------------------------------ */
  /* 回合导演                                                            */
  /* ------------------------------------------------------------------ */

  async playRound({ playerAction, aiAction, result, playerOpGain = 0, aiOpGain = 0 }) {
    const actions = [playerAction, aiAction];
    const skills = actions.map((action) => SKILLS[action.sid]);
    const nukeSide = skills.findIndex((skill) => skill.id === 24);
    const blockedDefenders = new Set(
      result.events.filter((event) => event.type === "blocked").map((event) => event.defender),
    );
    // 世界末日被正常防御挡下时，不再播放核爆终结演出，而是走普通格挡动画。
    if (nukeSide >= 0 && !blockedDefenders.has(1 - nukeSide)) {
      this.clearEffects();
      await this.wait(100);
      return this.playNuke(nukeSide);
    }

    this.clearEffects();
    const bothAttack = skills[0].type === "ATK" && skills[1].type === "ATK";
    const blocked = new Set(result.events.filter((event) => event.type === "blocked").map((event) => event.defender));
    const drains = new Map(result.events.filter((event) => event.type === "drain").map((event) => [event.actor, event]));
    const pulls = result.events.filter((event) => event.type === "pull");

    this.caption(`${actionText(playerAction)}　对　AI · ${actionText(aiAction)}`, 3200);
    this.label(0, actionText(playerAction), "PLAYER");
    this.label(1, actionText(aiAction), "");

    const tasks = [];
    const defense = [null, null];

    if (!bothAttack) {
      for (let side = 0; side < 2; side += 1) {
        const skill = skills[side];
        if (skill.type === "ATK") continue;
        if (skill.id === 10) {
          if (blocked.has(side)) {
            defense[side] = this.spawnDefense(side, "mirror");
            tasks.push(defense[side].entry);
          }
        } else if (skill.id === 21 || skill.id === 22 || skill.id === 23) {
          defense[side] = this.spawnDefense(side, "seal");
          tasks.push(defense[side].entry);
        } else if (skill.id === 11 || skill.id === 13) {
          defense[side] = this.spawnDefense(side, "shield", { big: skill.id === 13 });
          tasks.push(defense[side].entry);
        } else if (skill.type === "DRAIN") {
          defense[side] = this.spawnDefense(side, "vortex", { big: skill.big });
          tasks.push(defense[side].entry);
        }
      }
    }

    for (let side = 0; side < 2; side += 1) {
      const skill = skills[side];
      if (skill.type === "OP") tasks.push(this.charge(side, 1 + (side === 0 ? playerOpGain : aiOpGain)));
      if (skill.friction) tasks.push(this.clapHands(side, skill.big));
      if (skill.type === "COUNTER" && pulls.length === 0) tasks.push(this.cast(side));
    }

    for (const pull of pulls) {
      const targetSide = pull.target;
      const counterSide = 1 - targetSide;
      tasks.push(this.pull(counterSide, targetSide, skills[counterSide].big));
    }

    const castTasks = [
      this.cast(0),
      this.cast(1),
    ];
    await Promise.all(castTasks);
    await this.wait(70);

    const attackSides = [];
    if (skills[0].type === "ATK") attackSides.push(0);
    if (skills[1].type === "ATK") attackSides.push(1);

    if (bothAttack) {
      const mid = this.midPoint();
      await Promise.all([
        this.performAttack(0, playerAction, { x: mid.x, y: mid.y - 32 }),
        this.performAttack(1, aiAction, { x: mid.x, y: mid.y + 32 }),
      ]);
      await this.clash(mid);
      for (let side = 0; side < 2; side += 1) {
        if (result.damage[side] > 0) await this.hit(side);
      }
      await Promise.all(tasks);
      return { heldWhiteout: false };
    }

    if (attackSides.length === 1) {
      const attackSide = attackSides[0];
      const targetSide = 1 - attackSide;
      const attackSkill = skills[attackSide];
      const targetAction = actions[targetSide];
      const def = defense[targetSide];
      const targetPoint = def ? def.point : this.point(targetSide);
      const dragonTitleTask = [8, 12].includes(attackSkill.id)
        ? this.showDragonTitle(attackSkill.id, blocked.has(targetSide))
        : null;
      await this.performAttack(attackSide, actions[attackSide], targetPoint);

      if (def) {
        if (blocked.has(targetSide)) {
          if (def.kind === "mirror") {
            await this.reflect(def, attackSide, attackSkill, actions[attackSide].n);
            await this.hit(attackSide);
          } else if (def.kind === "vortex") {
            await this.absorb(def, drains.get(targetSide), Boolean(skills[targetSide].big));
          } else if (def.kind === "seal") {
            if (attackSkill.id === 6 || attackSkill.id === 7) {
              await this.collect(def, "wind", attackSkill.id === 7 ? 2 : 1);
            } else if (attackSkill.id === 8) {
              await this.collect(def, "dragon", 1);
            } else if (attackSkill.id === 12) {
              await this.collect(def, "gold", 1);
            } else {
              await this.blockDefense(def);
              await this.fadeDefense(def, 220);
            }
          } else {
            await this.blockDefense(def);
            await this.fadeDefense(def, 240);
          }
        } else {
          await this.shatterDefense(def);
          if (result.damage[targetSide] > 0) await this.hit(targetSide);
        }
      } else if (result.damage[targetSide] > 0) {
        await this.hit(targetSide);
      }
    } else {
      await this.wait(400);
    }

    for (const def of defense) {
      if (def?.active) await this.fadeDefense(def, 180);
    }
    if (dragonTitleTask) await dragonTitleTask;
    await Promise.all(tasks);
    return { heldWhiteout: false };
  }

  async performAttack(side, action, target) {
    const skill = SKILLS[action.sid];
    const n = action.n;
    switch (skill.id) {
      case 1:
        return this.gun(side, n, target);
      case 2:
        return this.lightning(side, n, target);
      case 3:
        return this.slash(side, target);
      case 4:
        return this.quake(side, target);
      case 5:
        return this.shards(side, target);
      case 6:
        return this.wind(side, target, 1);
      case 7:
        return this.wind(side, target, 2);
      case 8:
        return this.dragon(side, target, { gold: false, big: false });
      case 12:
        return this.dragon(side, target, { gold: true, big: true });
      case 14:
        return this.knives(side, n, target);
      default:
        return this.cast(side);
    }
  }
}
