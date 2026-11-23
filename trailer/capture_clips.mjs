import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:9223";
const URL = "http://127.0.0.1:8080/?record=1";
const OUT = path.resolve("clips");
const W = 1280;
const H = 720;

fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect() {
  const target = await fetch(`${BASE}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown") {
      errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
    }
    if (!msg.id) return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    id += 1;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Emulation.setDeviceMetricsOverride", {
    width: W, height: H, deviceScaleFactor: 1, mobile: false, screenWidth: W, screenHeight: H,
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true, userGesture: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const waitFor = async (expression, timeout = 30000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(expression)) return;
      await sleep(120);
    }
    throw new Error(`timeout: ${expression}`);
  };
  const screenshot = async () => {
    const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    return Buffer.from(r.data, "base64");
  };
  return { target, ws, send, evaluate, waitFor, screenshot, errors };
}

async function captureFrames(api, dir, count, delay = 12) {
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < count; i += 1) {
    const shot = await api.screenshot();
    fs.writeFileSync(path.join(dir, `frame_${String(i).padStart(3, "0")}.jpg`), shot);
    if (delay > 0) await sleep(delay);
  }
  console.log("CAP", path.basename(dir), count);
}

async function setupVersus() {
  const api = await connect();
  await api.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      localStorage.clear();
      localStorage.setItem("jie_game_cleared_v1", "1");
      localStorage.setItem("jie_debug_enabled_v1", "1");
      localStorage.setItem("jie_story_player_type_v1", "old");
      window.__JIE_ERRORS__ = [];
      window.addEventListener("error", e => window.__JIE_ERRORS__.push(String(e.message)));
    `,
  });
  await api.send("Page.navigate", { url: URL });
  await api.waitFor("document.readyState === 'complete' && !!document.querySelector('#menu-versus')");
  await sleep(700);
  await api.evaluate("document.querySelector('#menu-versus').click()");
  await api.waitFor("document.querySelector('#screen-versus').classList.contains('is-active')");
  await sleep(350);
  await api.evaluate("document.querySelector('[data-difficulty=\"normal\"]').click()");
  await api.evaluate("document.querySelector('#start-single').click()");
  await api.waitFor("document.querySelector('#screen-battle').classList.contains('is-active') && document.querySelectorAll('#skill-grid .skill').length > 0", 60000);
  await sleep(500);
  await api.evaluate(`
    (() => {
      const style = document.createElement('style');
      style.textContent = '#debug-fab{display:none!important}#clap-layer{display:none!important}';
      document.head.append(style);
    })()
  `);
  return api;
}

async function refill(api) {
  await api.evaluate("document.querySelector('#debug-fab').click()");
  await sleep(160);
  await api.evaluate("document.querySelector('#debug-fill').click()");
  await sleep(220);
  await api.evaluate(`
    (() => {
      for (const input of document.querySelectorAll('.debug-input[data-stat="hp"]')) {
        input.value = '6';
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const aiPt = document.querySelector('.debug-input[data-side="1"][data-stat="pt"]');
      if (aiPt) {
        aiPt.value = '2';
        aiPt.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()
  `);
  await sleep(300);
  await api.evaluate("document.querySelector('#debug-close').click()");
  await sleep(300);
}

async function captureSkills() {
  const api = await setupVersus();
  const skills = [
    ["jie", 9],
    ["gun", 1],
    ["gun2", 1],
    ["lightning", 2],
    ["fatal", 3],
    ["dragon", 8],
    ["quake", 4],
  ];
  for (const [name, sid] of skills) {
    await refill(api);
    const dir = path.join(OUT, `skill_${name}`);
    await api.evaluate(`document.querySelector('#skill-grid .skill[data-sid="${sid}"]').click()`);
    await sleep(140);
    if (name === "gun2") {
      await api.evaluate("document.querySelector('#hit-plus').click()");
      await sleep(100);
    }
    await api.evaluate("document.querySelector('#dock-confirm').click()");
    await captureFrames(api, dir, 54, 12);
    await sleep(1000);
    console.log("ERRORS", name, api.errors.slice(-3));
  }
  api.ws.close();
  await fetch(`${BASE}/json/close/${api.target.id}`).catch(() => {});
}

async function captureClap() {
  const api = await connect();
  await api.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      localStorage.clear();
      localStorage.setItem("jie_story_player_type_v1", "old");
      window.__JIE_ERRORS__ = [];
      window.addEventListener("error", e => window.__JIE_ERRORS__.push(String(e.message)));
    `,
  });
  await api.send("Page.navigate", { url: URL });
  await api.waitFor("document.readyState === 'complete' && !!document.querySelector('#menu-story')");
  await sleep(700);
  await api.evaluate("document.querySelector('#menu-story').click()");
  await api.waitFor("document.querySelector('#screen-story').classList.contains('is-active')");
  await sleep(300);
  await api.evaluate("document.querySelector('[data-chapter=\"prologue\"]').click()");
  await api.waitFor("!document.querySelector('#story-difficulty-overlay').hidden");
  await api.evaluate("document.querySelector('#story-difficulty-start').click()");
  await api.waitFor("!document.querySelector('#story-dialogue').hidden", 45000);
  let found = false;
  for (let i = 0; i < 80; i += 1) {
    if (await api.evaluate("document.querySelector('#clap-layer').classList.contains('is-active')")) {
      found = true;
      break;
    }
    if (await api.evaluate("!document.querySelector('#story-dialogue').hidden")) {
      await api.evaluate("document.querySelector('#story-dialogue').click()");
    }
    await sleep(100);
  }
  if (!found) {
    await api.waitFor("document.querySelector('#clap-layer').classList.contains('is-active')", 5000);
  }
  await captureFrames(api, path.join(OUT, "clap"), 60, 12);
  console.log("CLAP_ERRORS", api.errors.slice(-3));
  api.ws.close();
  await fetch(`${BASE}/json/close/${api.target.id}`).catch(() => {});
}

async function captureBoss() {
  const api = await connect();
  await api.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      localStorage.clear();
      localStorage.setItem("jie_story_player_type_v1", "old");
      localStorage.setItem("jie_story_slots_v1", JSON.stringify([{
        updatedAt: Date.now(), difficulty: "normal",
        progress: {
          version: 1,
          completed: ["prologue","chapter1","chapter2","chapter3","chapter4","chapter5","chapter6"],
          unlocked: ["prologue","chapter1","chapter2","chapter3","chapter4","chapter5","chapter6","finale"],
          skills: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24],
          memories: ["a","b"], bonuses: { hp: 3, pt: 1, tk: 1, opGain: 2 }
        }
      }, null, null]));
      window.__JIE_ERRORS__ = [];
      window.addEventListener("error", e => window.__JIE_ERRORS__.push(String(e.message)));
    `,
  });
  await api.send("Page.navigate", { url: URL });
  await api.waitFor("document.readyState === 'complete' && !!document.querySelector('#menu-story')");
  await sleep(700);
  await api.evaluate("document.querySelector('#menu-story').click()");
  await api.waitFor("document.querySelector('#screen-story').classList.contains('is-active')");
  await sleep(250);
  await api.evaluate("document.querySelector('[data-chapter=\"finale\"]').click()");
  await api.waitFor("!document.querySelector('#story-difficulty-overlay').hidden");
  await api.evaluate("document.querySelector('#story-difficulty-start').click()");
  await api.waitFor("!document.querySelector('#story-dialogue').hidden", 45000);
  for (let i = 0; i < 40; i += 1) {
    if (!(await api.evaluate("document.querySelector('#story-battle-start').hidden"))) break;
    if (!(await api.evaluate("document.querySelector('#story-dialogue').hidden"))) {
      await api.evaluate("document.querySelector('#story-dialogue').click()");
    }
    await sleep(90);
  }
  await api.evaluate("document.querySelector('#story-battle-start-btn').click()");
  await sleep(2500);
  await captureFrames(api, path.join(OUT, "boss"), 150, 12);
  console.log("BOSS_ERRORS", api.errors.slice(-3));
  api.ws.close();
  await fetch(`${BASE}/json/close/${api.target.id}`).catch(() => {});
}

async function main() {
  await captureSkills();
  // opening and boss clips already captured; keep this script focused on skills.
  console.log("DONE");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
