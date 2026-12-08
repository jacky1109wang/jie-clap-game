/**
 * 手动端到端冒烟测试。
 *
 * 前置：
 *   1. 在 game/ 目录启动 HTTP 服务（默认 8080 端口）
 *   2. 以 9223 端口启动 Chrome 调试实例
 *
 * 运行：
 *   node tests/browser-smoke.mjs
 *
 * 截图目录通过 JIE_SHOTS 环境变量指定。
 */
import fs from "node:fs";
import path from "node:path";

const DEBUG_BASE = "http://127.0.0.1:9223";
const APP_URL = "http://127.0.0.1:8080/";
const OUT_DIR = process.env.JIE_SHOTS || path.join(process.env.TEMP || ".", "jie-shots");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.mkdirSync(OUT_DIR, { recursive: true });

async function connect() {
  const target = await fetch(`${DEBUG_BASE}/json/new?about:blank`, { method: "PUT" }).then((response) => response.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const job = pending.get(message.id);
    if (!job) return;
    pending.delete(message.id);
    if (message.error) job.reject(new Error(`${message.error.message} (${job.method})`));
    else job.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    id += 1;
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { target, ws, send };
}

async function run() {
  const { target, ws, send } = await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 1440,
    screenHeight: 1000,
  });
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__JIE_ERRORS__ = [];
      localStorage.removeItem("jie_debug_enabled_v1");
      localStorage.removeItem("jie_show_live_odds_v1");
      localStorage.removeItem("jie_sfx_enabled_v1");
      localStorage.removeItem("jie_difficulty_v1");
      localStorage.removeItem("jie_story_slots_v1");
      localStorage.removeItem("jie_story_active_slot_v1");
      localStorage.setItem("jie_debug_unlocked_v1", "1");
      window.addEventListener("error", (event) => window.__JIE_ERRORS__.push(String(event.message)));
      window.addEventListener("unhandledrejection", (event) => window.__JIE_ERRORS__.push(String(event.reason)));`,
  });
  await send("Page.navigate", { url: APP_URL });

  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || "页面脚本异常");
    }
    return result.result?.value;
  };

  const waitFor = async (expression, timeout = 15000, label = expression) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(120);
    }
    throw new Error(`等待超时：${label}`);
  };

  const screenshot = async (name) => {
    const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const file = path.join(OUT_DIR, name);
    fs.writeFileSync(file, Buffer.from(result.data, "base64"));
    console.log("SHOT", file);
  };

  const assertNoErrors = async (label) => {
    const errors = await evaluate("window.__JIE_ERRORS__ || []");
    if (errors.length) throw new Error(`${label} 页面运行错误：${errors.join(" | ")}`);
  };

  await waitFor("document.readyState === 'complete' && !!document.querySelector('#screen-home.is-active')", 15000, "首页");
  const home = await evaluate(`({
    menu: [...document.querySelectorAll('.menu-item .menu-copy strong')].map(x => x.textContent),
    settingsLocked: document.querySelector('#menu-settings').getAttribute('aria-disabled'),
    debugStored: localStorage.getItem('jie_debug_enabled_v1')
  })`);
  console.log("HOME", JSON.stringify(home));
  await screenshot("smoke-home.png");

  // 设置：开启 Debug、关闭实时胜率
  await evaluate("document.querySelector('#menu-settings').click()");
  await waitFor("document.querySelector('#screen-settings').classList.contains('is-active')", 5000, "设置页");
  await evaluate("document.querySelector('#debug-toggle').click()");
  await evaluate("document.querySelector('#live-odds-toggle').click()");
  await sleep(250);
  const settings = await evaluate(`({
    cards: document.querySelectorAll('.settings-card').length,
    debug: document.querySelector('#debug-toggle').checked,
    debugStatus: document.querySelector('#debug-status').textContent,
    debugStored: localStorage.getItem('jie_debug_enabled_v1'),
    liveOdds: document.querySelector('#live-odds-toggle').checked,
    liveOddsStatus: document.querySelector('#live-odds-status').textContent,
    liveOddsStored: localStorage.getItem('jie_show_live_odds_v1'),
    sfx: document.querySelector('#sfx-toggle').checked,
    sfxStatus: document.querySelector('#sfx-status').textContent
  })`);
  console.log("SETTINGS", JSON.stringify(settings));
  if (!settings.debug || settings.liveOdds || settings.liveOddsStored !== "0" || settings.cards !== 5 || !settings.sfx) {
    throw new Error("设置开关状态异常");
  }
  // 验证音效开关与首次用户操作后的音频上下文。
  await evaluate("document.querySelector('#sfx-toggle').click()");
  await sleep(120);
  const sfxOff = await evaluate("({enabled: window.__JIE_AUDIO__.enabled, stored: localStorage.getItem('jie_sfx_enabled_v1')})");
  await evaluate("document.querySelector('#sfx-toggle').click()");
  await waitFor("window.__JIE_AUDIO__?.ctx?.state === 'running'", 5000, "音频上下文");
  await waitFor("Object.keys(window.__JIE_AUDIO__?.roars || {}).length === 2", 5000, "龙吼素材");
  const sfxOn = await evaluate("({enabled: window.__JIE_AUDIO__.enabled, stored: localStorage.getItem('jie_sfx_enabled_v1'), roars: Object.keys(window.__JIE_AUDIO__.roars)})");
  console.log("AUDIO", JSON.stringify({ sfxOff, sfxOn }));
  if (sfxOff.enabled || sfxOff.stored !== "0" || !sfxOn.enabled || sfxOn.stored !== "1" || sfxOn.roars.length !== 2) {
    throw new Error("音效开关或龙吼素材加载异常");
  }
  await screenshot("smoke-settings.png");
  await evaluate("document.querySelector('#settings-back').click()");
  await waitFor("document.querySelector('#screen-home').classList.contains('is-active')", 5000, "返回首页");

  // 对战选择
  await evaluate("document.querySelector('#menu-versus').click()");
  await waitFor("document.querySelector('#screen-versus').classList.contains('is-active')", 5000, "对战选择");
  await evaluate("document.querySelectorAll('[data-difficulty]')[0].click()");
  await sleep(150);
  const difficulty = await evaluate(`({
    selected: document.querySelector('[data-difficulty="hell"]').classList.contains('is-selected'),
    checked: document.querySelector('[data-difficulty="hell"]').getAttribute('aria-checked'),
    stored: localStorage.getItem('jie_difficulty_v1'),
    note: document.querySelector('#difficulty-note').textContent
  })`);
  console.log("DIFFICULTY", JSON.stringify(difficulty));
  if (!difficulty.selected || difficulty.checked !== "true" || difficulty.stored !== "hell") {
    throw new Error("难度选择没有正确保存");
  }
  await evaluate("document.querySelector('.mode-online').click()");
  await sleep(150);
  console.log("ONLINE_TOAST", await evaluate("document.querySelector('#toast').textContent"));
  await screenshot("smoke-versus.png");

  // 单人战斗
  await evaluate("document.querySelector('#start-single').click()");
  await waitFor("document.querySelector('#screen-battle').classList.contains('is-active')", 30000, "进入战斗");
  await waitFor("document.querySelector('#loading-overlay').hidden === true", 30000, "关闭加载层");
  await sleep(350);
  const layout = await evaluate(`(() => {
    const stage = document.querySelector('#battle-stage').getBoundingClientRect();
    const player = document.querySelector('#player-orb').getBoundingClientRect();
    const ai = document.querySelector('#ai-orb').getBoundingClientRect();
    const skills = document.querySelector('.stage-skills').getBoundingClientRect();
    const tiles = [...document.querySelectorAll('.skill')];
    const disabled = tiles.filter(t => t.disabled);
    return {
      tiles: tiles.length,
      disabled: disabled.length,
      disabledOpacity: disabled.length ? getComputedStyle(disabled[0]).opacity : null,
      stage: { left: stage.left, top: stage.top, width: stage.width, height: stage.height },
      playerX: player.left + player.width / 2,
      aiX: ai.left + ai.width / 2,
      skills: { left: skills.left, top: skills.top },
      round: document.querySelector('#round-number').textContent,
      difficulty: document.querySelector('#battle-difficulty').textContent,
      debugEntryVisible: document.querySelector('#debug-fab').hidden === false,
      oddsRingHidden: document.querySelector('#odds-ring').hidden,
      oddsOffVisible: !document.querySelector('#odds-off-note').hidden,
      oddsRingDisplay: getComputedStyle(document.querySelector('#odds-ring')).display,
      errors: window.__JIE_ERRORS__,
    };
  })()`);
  console.log("BATTLE_LAYOUT", JSON.stringify(layout));
  if (layout.tiles !== 24) throw new Error("技能数量不是 24");
  if (layout.disabled !== 8) throw new Error("初始不可用技能数量异常");
  if (Number(layout.disabledOpacity) > 0.5) throw new Error("不可用技能没有半透明");
  if (!(layout.playerX < layout.stage.width / 2 && layout.aiX > layout.stage.width / 2)) {
    throw new Error("玩家/AI 没有分居两侧");
  }
  if (!(layout.skills.left < layout.stage.width / 2 && layout.skills.top < layout.stage.height / 2)) {
    throw new Error("招式谱不在左上角");
  }
  if (!layout.oddsRingHidden || !layout.oddsOffVisible || layout.oddsRingDisplay !== "none") {
    throw new Error("关闭设置后战斗界面仍显示实时胜率");
  }
  if (layout.difficulty !== "地狱") throw new Error("战斗顶栏没有显示所选难度");
  await screenshot("smoke-battle.png");

  // Debug 面板与资源补满
  await evaluate("document.querySelector('#debug-fab').click()");
  await waitFor("document.querySelector('#debug-console').hidden === false", 3000, "Debug 面板");
  await evaluate("document.querySelector('#debug-fill').click()");
  await evaluate(`(() => {
    const input = document.querySelector('#debug-0-hp');
    input.value = '5.5';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const aiPoints = document.querySelector('#debug-1-pt');
    aiPoints.value = '2';
    aiPoints.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(250);
  const debug = await evaluate(`({
    player: [document.querySelector('#player-hp').textContent, document.querySelector('#player-pt').textContent, document.querySelector('#player-tk').textContent],
    ai: [document.querySelector('#ai-hp').textContent, document.querySelector('#ai-pt').textContent, document.querySelector('#ai-tk').textContent],
    inputHp: document.querySelector('#debug-0-hp').value,
    hpPlusEnabled: !document.querySelector('button[data-side="0"][data-stat="hp"][data-delta="1"]').disabled,
    panel: document.querySelector('#debug-console').hidden
  })`);
  console.log("DEBUG", JSON.stringify(debug));
  if (debug.player[0] !== "5.5" || debug.inputHp !== "5.5" || !debug.hpPlusEnabled || debug.ai[1] !== "2") {
    throw new Error("Debug 血量直接输入或加号按钮异常");
  }
  await screenshot("smoke-debug.png");
  // 截图后把资源恢复到初始值，避免 AI 大摩在安全回合中摩擦自伤。
  await evaluate(`(() => {
    const set = (id, value) => {
      const input = document.getElementById(id);
      input.value = String(value);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('debug-0-pt', 2);
    set('debug-0-tk', 1);
    set('debug-1-pt', 2);
    set('debug-1-tk', 1);
    return true;
  })()`);
  await sleep(150);
  await evaluate("document.querySelector('#debug-close').click()");

  // 第一回合：结（运营招式不会触发大摩的摩擦反噬）
  await evaluate("document.querySelector('button[data-sid=\"9\"]').click()");
  await waitFor("document.querySelectorAll('.log-entry').length >= 1", 15000, "第一回合结算");
  await waitFor("document.querySelector('#phase-label').textContent !== '交手'", 10000, "第一回合结束");
  const firstOver = await evaluate("document.querySelector('#result-overlay').hidden === false");
  const firstRound = await evaluate(`({
    log: document.querySelector('#log-body').innerText.slice(0, 220),
    hp: [document.querySelector('#player-hp').textContent, document.querySelector('#ai-hp').textContent],
    over: document.querySelector('#result-overlay').hidden === false,
    errors: window.__JIE_ERRORS__
  })`);
  console.log("FIRST_ROUND", JSON.stringify(firstRound));
  if (firstOver) throw new Error("安全的结回合不应直接结束对局");
  await screenshot("smoke-round.png");

  // 构造第二回合：双方低血量，强制 AI 首条策略（电波）命中，玩家用结不攻击。
  await evaluate("document.querySelector('#debug-fab').click()");
  await waitFor("document.querySelector('#debug-console').hidden === false", 3000, "Debug 面板");
  await evaluate("document.querySelector('#debug-fill').click()");
  await evaluate(`(() => {
    const set = (id, value) => {
      const input = document.getElementById(id);
      input.value = String(value);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('debug-0-hp', 0.5);
    set('debug-0-pt', 2);
    set('debug-0-tk', 1);
    set('debug-1-hp', 2);
    set('debug-1-pt', 2);
    set('debug-1-tk', 1);
    return true;
  })()`);
  await sleep(250);
  console.log("ROUND2_STATE", await evaluate(`({
    hp: [document.querySelector('#player-hp').textContent, document.querySelector('#ai-hp').textContent],
    pt: [document.querySelector('#player-pt').textContent, document.querySelector('#ai-pt').textContent],
    tk: [document.querySelector('#player-tk').textContent, document.querySelector('#ai-tk').textContent]
  })`));
  await evaluate("document.querySelector('#debug-close').click()");
  await evaluate("window.__origRandom = Math.random; Math.random = () => 0; true");
  try {
    await evaluate("document.querySelector('button[data-sid=\"9\"]').click()");
    await waitFor("document.querySelector('#result-overlay').hidden === false", 20000, "第二回合结算层");
  } finally {
    await evaluate("if (window.__origRandom) Math.random = window.__origRandom; true");
  }
  await sleep(300);
  const result = await evaluate(`({
    title: document.querySelector('#result-title').textContent,
    seal: document.querySelector('#result-seal').textContent,
    rounds: document.querySelector('#result-rounds').textContent,
    replayDisabled: document.querySelector('#result-replay').disabled,
    log: document.querySelector('#log-body').innerText.slice(-280),
    errors: window.__JIE_ERRORS__
  })`);
  console.log("RESULT", JSON.stringify(result));
  if (result.rounds !== "2" || result.replayDisabled) {
    throw new Error("结算或复盘入口异常");
  }
  await screenshot("smoke-result.png");

  // 对局复盘：逐回合查看行动、血量/点数/免单变化和胜率曲线。
  await evaluate("document.querySelector('#result-replay').click()");
  await waitFor("document.querySelector('#replay-overlay').hidden === false", 5000, "复盘面板");
  const replay = await evaluate(`({
    index: document.querySelector('#replay-index').textContent,
    total: document.querySelector('#replay-total').textContent,
    timeline: document.querySelectorAll('.replay-timeline-btn').length,
    chart: !!document.querySelector('#replay-chart svg'),
    actions: document.querySelector('#replay-actions').innerText,
    stats: document.querySelector('#replay-stats').innerText,
    outcome: document.querySelector('#replay-outcome').textContent,
    errors: window.__JIE_ERRORS__
  })`);
  console.log("REPLAY", JSON.stringify({ ...replay, actions: replay.actions.slice(0, 120), stats: replay.stats.slice(0, 120) }));
  if (replay.total !== "2" || replay.timeline !== 2 || !replay.chart || !replay.actions.includes("结") || !replay.stats.includes("血量")) {
    throw new Error("复盘内容不完整");
  }
  await screenshot("smoke-replay.png");
  await evaluate("document.querySelector('#replay-next').click()");
  await sleep(150);
  const replayNext = await evaluate(`({
    index: document.querySelector('#replay-index').textContent,
    outcome: document.querySelector('#replay-outcome').textContent,
    chart: !!document.querySelector('#replay-chart svg'),
    nextDisabled: document.querySelector('#replay-next').disabled
  })`);
  console.log("REPLAY_NEXT", JSON.stringify(replayNext));
  if (replayNext.index !== "2" || !replayNext.chart || !replayNext.nextDisabled) {
    throw new Error("复盘翻页或胜率曲线异常");
  }
  await screenshot("smoke-replay-round2.png");
  await evaluate("document.querySelector('#replay-close').click()");
  await waitFor("document.querySelector('#result-overlay').hidden === false", 3000, "返回结算");
  await evaluate("document.querySelector('#result-back').click()");
  await waitFor("document.querySelector('#screen-versus').classList.contains('is-active')", 5000, "返回对战选择");
  await evaluate("document.querySelector('#versus-back').click()");
  await waitFor("document.querySelector('#screen-home').classList.contains('is-active')", 5000, "返回首页");
  await evaluate("document.querySelector('#menu-story').click()");
  await waitFor("document.querySelector('#screen-story').classList.contains('is-active')", 5000, "打开故事模式");
  const storyHub = await evaluate(`({
    slots: document.querySelectorAll('#story-slots [data-story-slot]').length,
    chapters: [...document.querySelectorAll('#story-chapters .story-chapter-card')].map(card => card.querySelector('strong').textContent),
    states: [...document.querySelectorAll('#story-chapters .story-chapter-state')].map(state => state.textContent)
  })`);
  console.log("STORY_HUB", JSON.stringify(storyHub));
  if (storyHub.slots !== 3 || storyHub.chapters[0] !== "旧礼堂" || storyHub.chapters[1] !== "橘子树角落" ||
      storyHub.chapters[2] === "未解锁" || storyHub.states[2] !== "DEBUG" ||
      storyHub.chapters[3] === "未解锁" || storyHub.states[3] !== "DEBUG") {
    throw new Error("故事模式章节/存档入口异常");
  }

  await assertNoErrors("最终");
  ws.close();
  await fetch(`${DEBUG_BASE}/json/close/${target.id}`).catch(() => {});
  console.log("SMOKE_OK", OUT_DIR);
}

run().catch((error) => {
  console.error("BROWSER_SMOKE_FAILED", error);
  process.exitCode = 1;
});
