import {
  SKILLS, SKILL_ORDER, TYPE_META, costText, describeSkill, createSkillTile,
} from "./skills.js";
import {
  createGame, canAfford, maxHits, runRound, defValid, legalActions, ptMaxFor, singleCost,
} from "./engine.js";
import {
  chooseAiAction, chooseBossAction, chooseStoryPolicyAction, theoreticalAiWinRate,
} from "./ai.js";
import { BattleFX } from "./fx.js";
import { GameAudio } from "./audio.js";
import {
  DIFFICULTIES, DIFFICULTY_ORDER, DEFAULT_DIFFICULTY, getDifficulty,
} from "./difficulty.js";
import {
  STORY_CHAPTERS, getStoryChapter, createStoryProgress, normalizeStoryProgress,
  chapterUnlocked, chapterCompleted, applyChapterRewards, storySkillIds, storyEntryState,
} from "./story.js";

const $ = (id) => document.getElementById(id);
const DEBUG_KEY = "jie_debug_enabled_v1";
const DEBUG_UNLOCK_KEY = "jie_debug_unlocked_v1";
const GAME_CLEARED_KEY = "jie_game_cleared_v1";
const DEBUG_SECRET = "803803";
const ACHIEVEMENT_KEY = "jie_achievements_v1";
const QUICK_STREAK_KEY = "jie_quick_streak_v1";
const ACHIEVEMENTS = [
  { id: "scale",    name: "拔去逆鳞",   desc: "用青龙收收掉一个青龙波。" },
  { id: "sinew",    name: "挑断龙筋",   desc: "用金龙收收掉一个金龙波。" },
  { id: "not-counted", name: "这局不算", desc: "和绿色怪捷打成平手，并达成隐藏结局。" },
  { id: "hacker",   name: "黑客",       desc: "打开 Debug 模式。" },
  { id: "three-gun", name: "三枪神迹",  desc: "玩家使用三枪，对手使用单个不小于 6 费的招式，并打成平手。" },
  { id: "supplier", name: "更换供应商", desc: "通关故事模式。" },
  { id: "quick-draw", name: "快枪手",   desc: "连续两局在对战模式第一回合使用两枪击败对手。" },
];
const CREDITS = [
  { name: "王家棋大帅哥", role: "游戏制作" },
  { name: "Peterpang", role: "技术顾问" },
  { name: "y.c.y", role: "文学顾问" },
];
const LIVE_ODDS_KEY = "jie_show_live_odds_v1";
const DIFFICULTY_KEY = "jie_difficulty_v1";
const STORY_SLOTS_KEY = "jie_story_slots_v1";
const STORY_ACTIVE_KEY = "jie_story_active_slot_v1";
const PLAYER_TYPE_KEY = "jie_story_player_type_v1";
const screenEls = {
  home: $("screen-home"),
  versus: $("screen-versus"),
  story: $("screen-story"),
  guide: $("screen-guide"),
  settings: $("screen-settings"),
  battle: $("screen-battle"),
  exit: $("screen-exit"),
};

const ui = {
  skillGrid: $("skill-grid"),
  skillHint: $("skill-hint"),
  playerHud: $("hud-player"),
  aiHud: $("hud-ai"),
  playerHp: $("player-hp"),
  playerHpBar: $("player-hp-bar"),
  playerPt: $("player-pt"),
  playerTk: $("player-tk"),
  aiHp: $("ai-hp"),
  aiHpBar: $("ai-hp-bar"),
  aiPt: $("ai-pt"),
  aiTk: $("ai-tk"),
  roundBadge: $("round-number"),
  roundCenter: $("round-number-center"),
  battleDifficulty: $("battle-difficulty"),
  battleTitle: $("battle-title"),
  battleModeText: $("battle-mode-text"),
  battleRestart: $("battle-restart"),
  battleExit: $("battle-exit"),
  skillsCount: $("skills-count"),
  aiName: $("ai-name"),
  aiSide: $("ai-side"),
  aiOrbName: $("ai-orb-name"),
  aiOrbSub: $("ai-orb-sub"),
  difficultyGrid: $("difficulty-grid"),
  difficultyNote: $("difficulty-note"),
  phase: $("phase-label"),
  aiStatus: $("ai-status"),
  aiOdds: $("ai-odds"),
  oddsRing: $("odds-ring"),
  oddsOffNote: $("odds-off-note"),
  log: $("log-body"),
  logCount: $("log-count"),
  actionDock: $("action-dock"),
  dockSkill: $("dock-skill"),
  dockDetail: $("dock-detail"),
  hitMinus: $("hit-minus"),
  hitPlus: $("hit-plus"),
  hitCount: $("hit-count"),
  dockCancel: $("dock-cancel"),
  dockConfirm: $("dock-confirm"),
  loading: $("loading-overlay"),
  loadingTitle: $("loading-title"),
  loadingStatus: $("loading-status"),
  loadingBar: $("loading-bar"),
  loadingNote: $("loading-note"),
  loadingCancel: $("loading-cancel"),
  clapLayer: $("clap-layer"),
  clapRound: $("clap-round"),
  result: $("result-overlay"),
  resultCard: $("result-card"),
  resultSeal: $("result-seal"),
  resultTitle: $("result-title"),
  resultSub: $("result-sub"),
  resultRounds: $("result-rounds"),
  resultHp: $("result-hp"),
  resultActions: $("result-actions"),
  resultReplay: $("result-replay"),
  replay: $("replay-overlay"),
  replaySub: $("replay-sub"),
  replayClose: $("replay-close"),
  replayBack: $("replay-back"),
  replayPrev: $("replay-prev"),
  replayNext: $("replay-next"),
  replayIndex: $("replay-index"),
  replayTotal: $("replay-total"),
  replayTimeline: $("replay-timeline"),
  replayActions: $("replay-actions"),
  replayStats: $("replay-stats"),
  replayOutcome: $("replay-outcome"),
  replayChart: $("replay-chart"),
  confirm: $("confirm-overlay"),
  confirmTitle: $("confirm-title"),
  confirmText: $("confirm-text"),
  confirmCancel: $("confirm-cancel"),
  confirmOk: $("confirm-ok"),
  toast: $("toast"),
  battleStage: $("battle-stage"),
  stageCaption: $("stage-caption"),
  playerOrb: $("player-orb"),
  aiOrb: $("ai-orb"),
  debugToggle: $("debug-toggle"),
  debugStatus: $("debug-status"),
  debugFab: $("debug-fab"),
  debugConsole: $("debug-console"),
  debugControls: $("debug-controls"),
  debugClose: $("debug-close"),
  debugFill: $("debug-fill"),
  debugKeyOverlay: $("debug-key-overlay"),
  debugKeyInput: $("debug-key-input"),
  debugKeyError: $("debug-key-error"),
  debugKeySubmit: $("debug-key-submit"),
  debugKeyCancel: $("debug-key-cancel"),
  achievementsOpen: $("achievements-open"),
  achievementsOverlay: $("achievements-overlay"),
  achievementsList: $("achievements-list"),
  achievementsCount: $("achievements-count"),
  achievementsClose: $("achievements-close"),
  achievementsReset: $("achievements-reset"),
  achievementToast: $("achievement-toast"),
  achievementToastName: $("achievement-toast-name"),
  debugForceSelect: $("debug-force-select"),
  debugForceLock: $("debug-force-lock"),
  debugForceClear: $("debug-force-clear"),
  debugForceStatus: $("debug-force-status"),
  liveOddsToggle: $("live-odds-toggle"),
  liveOddsStatus: $("live-odds-status"),
  sfxToggle: $("sfx-toggle"),
  sfxStatus: $("sfx-status"),
  nukeWhiteout: $("nuke-whiteout"),
  storySlots: $("story-slots"),
  storyChapters: $("story-chapters"),
  storyProgressNote: $("story-progress-note"),
  storySave: $("story-save"),
  storyReset: $("story-reset"),
  storyDifficulty: $("story-difficulty-overlay"),
  storyDifficultyTitle: $("story-difficulty-title"),
  storyDifficultyCopy: $("story-difficulty-copy"),
  storyDifficultyGrid: $("story-difficulty-grid"),
  storyDifficultyNote: $("story-difficulty-note"),
  storyDifficultyCancel: $("story-difficulty-cancel"),
  storyDifficultyStart: $("story-difficulty-start"),
  storyDialogue: $("story-dialogue"),
  storyDialogueChapter: $("story-dialogue-chapter"),
  storyDialogueProgress: $("story-dialogue-progress"),
  storySpeaker: $("story-speaker"),
  storyLine: $("story-line"),
  storyHoldFill: $("story-hold-fill"),
  storyFail: $("story-fail-overlay"),
  storyFailTitle: $("story-fail-title"),
  storyFailCopy: $("story-fail-copy"),
  storyFailRetry: $("story-fail-retry"),
  storyFailExit: $("story-fail-exit"),
  storyComplete: $("story-complete-overlay"),
  storyCompleteTitle: $("story-complete-title"),
  storyCompleteCopy: $("story-complete-copy"),
  storyRewardList: $("story-reward-list"),
  storyUpgradeReveal: $("story-upgrade-reveal"),
  storyUpgradeList: $("story-upgrade-list"),
  storyUpgradeCount: $("story-upgrade-count"),
  storyCompleteBack: $("story-complete-back"),
  creditsOverlay: $("credits-overlay"),
  creditsRoll: $("credits-roll"),
  creditsList: $("credits-list"),
  creditsQr: $("credits-qr"),
  creditsClose: $("credits-close"),
  creditsHint: $("credits-hint"),
  creditsStaticOverlay: $("credits-static-overlay"),
  creditsStaticList: $("credits-static-list"),
  creditsStaticClose: $("credits-static-close"),
  menuCredits: $("menu-credits"),
  storyVictory: $("story-victory"),
  storyVictoryNote: $("story-victory-note"),
  storyContinue: $("story-continue"),
  storyContinueBtn: $("story-continue-btn"),
  storyBattleStart: $("story-battle-start"),
  storyBattleStartTitle: $("story-battle-start-title"),
  storyBattleStartCopy: $("story-battle-start-copy"),
  storyBattleStartBtn: $("story-battle-start-btn"),
  battleTransition: $("battle-transition"),
  battleTransitionCopy: $("battle-transition-copy"),
  storyScene: $("story-scene"),
  bossLives: $("boss-lives"),
  bossLivesCount: $("boss-lives-count"),
  bossLivesDots: $("boss-lives-dots"),
  bossPhase: $("boss-phase"),
  bossBackdrop: $("boss-backdrop"),
  bossPhaseOverlay: $("boss-phase-overlay"),
  bossPhaseTitle: $("boss-phase-title"),
  bossPhaseLine: $("boss-phase-line"),
  bossPhaseHeal: $("boss-phase-heal"),
  bossPhaseMove: $("boss-phase-move"),
  bossPhaseContinue: $("boss-phase-continue"),
  playerTypeOverlay: $("player-type-overlay"),
  storyTutorial: $("story-tutorial"),
  tutorialSkillStrip: $("tutorial-skill-strip"),
  tutorialClose: $("tutorial-close"),
  tutorialSkills: $("tutorial-skills"),
  skillDetailOverlay: $("skill-detail-overlay"),
  skillDetailPreview: $("skill-detail-preview"),
  skillDetailName: $("skill-detail-name"),
  skillDetailLabel: $("skill-detail-label"),
  skillDetailDesc: $("skill-detail-desc"),
  skillDetailPrev: $("skill-detail-prev"),
  skillDetailNext: $("skill-detail-next"),
  skillDetailClose: $("skill-detail-close"),
  storyEnding: $("story-ending"),
  storyUnlockPreviews: $("story-unlock-previews"),
  guideRules: $("guide-rules"),
  guideSkills: $("guide-skills"),
};

const audio = new GameAudio();

const fx = new BattleFX({
  stage: ui.battleStage,
  layer: $("fx-layer"),
  whiteout: ui.nukeWhiteout,
  caption: ui.stageCaption,
  playerOrb: ui.playerOrb,
  aiOrb: ui.aiOrb,
  playerHud: ui.playerHud,
  aiHud: ui.aiHud,
});

const app = {
  game: null,
  tables: null,
  busy: false,
  loading: false,
  loadAttempt: 0,
  selected: null,
  pendingN: 1,
  confirmAction: null,
  toastTimer: null,
  achievementToastTimer: null,
  rewardRevealTimers: [],
  creditsTimer: null,
  creditsSkipTimer: null,
  creditsActive: false,
  creditsFromEnding: false,
  creditsAnimationHandler: null,
  screen: "home",
  debugEnabled: readDebugPreference(),
  debugOpen: false,
  achievements: readAchievements(),
  forcedAiMove: null,
  versusMatch: null,
  guideDemo: null,
  showLiveOdds: readLiveOddsPreference(),
  difficulty: readDifficultyPreference(),
  replay: null,
  replayIndex: 0,
  mode: "versus",
  story: null,
  storySlots: [],
  storySlot: 1,
  storyProgress: createStoryProgress(),
  storyPendingChapter: null,
  storyBattle: null,
  dialogue: null,
  storyHoldTimer: null,
  storyHoldInterval: null,
  storyHoldActive: false,
  storyHoldFired: false,
  playerType: readPlayerType(),
  skillDetailList: [],
  skillDetailIndex: 0,
  tutorialNext: null,
  storyContinue: false,
  pendingBattleStep: null,
  battleTransitionBusy: false,
  bossPhaseResolve: null,
};

const DEFAULT_HINT = "选择一式出招。灰色招式当前资源不足。";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pad2 = (value) => String(value).padStart(2, "0");
const formatNum = (value) => Number(Number(value).toFixed(2)).toString();
const hpText = (value) => Math.max(0, value).toFixed(1);

function hasClearedGame() {
  try {
    if (localStorage.getItem(GAME_CLEARED_KEY) === "1") return true;
    const slots = JSON.parse(localStorage.getItem(STORY_SLOTS_KEY) || "[]");
    return Array.isArray(slots) && slots.some((slot) => {
      const progress = slot?.progress;
      return Boolean(progress?.ending) || (Array.isArray(progress?.completed) && progress.completed.includes("finale"));
    });
  } catch {
    return false;
  }
}

function hasDebugAccess() {
  if (hasClearedGame()) return true;
  try {
    return localStorage.getItem(DEBUG_UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

function markGameCleared() {
  try {
    localStorage.setItem(GAME_CLEARED_KEY, "1");
  } catch {
    // 隐私模式下仍允许本次会话继续。
  }
  unlockAchievement("supplier");
}

function readDebugPreference() {
  try {
    return localStorage.getItem(DEBUG_KEY) === "1" && hasDebugAccess();
  } catch {
    return false;
  }
}

function saveDebugPreference(enabled) {
  try {
    localStorage.setItem(DEBUG_KEY, enabled ? "1" : "0");
  } catch {
    // 隐私模式可能禁止 localStorage；调试仍然在当前页面生效。
  }
}

function readAchievements() {
  try {
    const ids = JSON.parse(localStorage.getItem(ACHIEVEMENT_KEY) || "[]");
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => ACHIEVEMENTS.some((item) => item.id === id)))] : [];
  } catch {
    return [];
  }
}

function saveAchievements() {
  try {
    localStorage.setItem(ACHIEVEMENT_KEY, JSON.stringify(app.achievements));
  } catch {
    // 当前会话仍然保留。
  }
}

function unlockAchievement(id) {
  if (!id || app.achievements.includes(id)) return;
  const item = ACHIEVEMENTS.find((entry) => entry.id === id);
  if (!item) return;
  app.achievements.push(id);
  saveAchievements();
  showAchievementUnlock(item);
  if (ui.achievementsOverlay && !ui.achievementsOverlay.hidden) renderAchievements();
}

function showAchievementUnlock(item) {
  if (!ui.achievementToast) return;
  clearTimeout(app.achievementToastTimer);
  ui.achievementToastName.textContent = item.name;
  ui.achievementToast.hidden = false;
  ui.achievementToast.classList.remove("is-visible");
  void ui.achievementToast.offsetWidth;
  ui.achievementToast.classList.add("is-visible");
  audio.ui("toggle");
  app.achievementToastTimer = setTimeout(() => {
    ui.achievementToast.classList.remove("is-visible");
    setTimeout(() => {
      if (!ui.achievementToast.classList.contains("is-visible")) ui.achievementToast.hidden = true;
    }, 240);
  }, 3400);
}

function resetAchievements() {
  app.achievements = [];
  saveAchievements();
  saveQuickStreak(0);
  renderAchievements();
  toast("成就进度已重置。");
}

function renderAchievements() {
  if (!ui.achievementsList) return;
  ui.achievementsCount.textContent = `${app.achievements.length} / ${ACHIEVEMENTS.length}`;
  ui.achievementsList.replaceChildren();
  for (const item of ACHIEVEMENTS) {
    const unlocked = app.achievements.includes(item.id);
    const row = document.createElement("div");
    row.className = `achievement-item ${unlocked ? "is-unlocked" : "is-locked"}`;
    const seal = document.createElement("span");
    seal.className = "achievement-seal";
    seal.textContent = unlocked ? "成" : "?";
    const copy = document.createElement("div");
    copy.className = "achievement-copy";
    const name = document.createElement("b");
    name.textContent = unlocked ? item.name : "未解锁";
    const desc = document.createElement("p");
    desc.textContent = item.desc;
    copy.append(name, desc);
    row.append(seal, copy);
    ui.achievementsList.append(row);
  }
}

function openAchievements() {
  renderAchievements();
  ui.achievementsOverlay.hidden = false;
}

function closeAchievements() {
  ui.achievementsOverlay.hidden = true;
}

function fillCreditsList(container, withThanks = false) {
  if (!container) return;
  container.replaceChildren();
  for (const person of CREDITS) {
    const row = document.createElement("div");
    row.className = "credits-person";
    const name = document.createElement("b");
    name.textContent = person.name;
    const role = document.createElement("span");
    role.textContent = person.role;
    row.append(name, role);
    container.append(row);
  }
  if (withThanks) {
    const thanks = document.createElement("p");
    thanks.className = "credits-thanks";
    thanks.textContent = "鸣谢：全体市北人";
    container.append(thanks);
  }
}

function openCreditsStatic() {
  fillCreditsList(ui.creditsStaticList, true);
  ui.creditsStaticOverlay.hidden = false;
  audio.ui("toggle");
}

function closeCreditsStatic() {
  ui.creditsStaticOverlay.hidden = true;
}

function startCreditsRoll(fromEnding = false) {
  clearTimeout(app.creditsTimer);
  clearTimeout(app.creditsSkipTimer);
  app.creditsFromEnding = fromEnding;
  fillCreditsList(ui.creditsList, false);
  ui.creditsStaticOverlay.hidden = true;
  ui.creditsOverlay.hidden = false;
  ui.creditsRoll.hidden = false;
  ui.creditsQr.hidden = true;
  ui.creditsQr.classList.remove("is-visible");
  ui.creditsHint.hidden = false;
  ui.creditsRoll.classList.remove("is-rolling");
  ui.creditsRoll.style.setProperty("--credits-duration", "20s");
  void ui.creditsRoll.offsetWidth;
  if (app.creditsAnimationHandler) {
    ui.creditsRoll.removeEventListener("animationend", app.creditsAnimationHandler);
  }
  app.creditsAnimationHandler = () => showCreditsQr();
  ui.creditsRoll.addEventListener("animationend", app.creditsAnimationHandler, { once: true });
  ui.creditsRoll.classList.add("is-rolling");
  app.creditsActive = true;
  // 动画结束后立即显示赞赏码；计时器只作为动画事件的兜底。
  app.creditsSkipTimer = setTimeout(showCreditsQr, 21200);
}

function showCreditsQr() {
  if (ui.creditsOverlay.hidden) return;
  clearTimeout(app.creditsSkipTimer);
  ui.creditsRoll.classList.remove("is-rolling");
  ui.creditsRoll.hidden = true;
  ui.creditsHint.hidden = true;
  ui.creditsQr.hidden = false;
  ui.creditsQr.classList.remove("is-visible");
  void ui.creditsQr.offsetWidth;
  ui.creditsQr.classList.add("is-visible");
  app.creditsActive = true;
  audio.ui("toggle");
}

function skipCredits() {
  if (ui.creditsOverlay.hidden) return;
  if (ui.creditsQr.hidden) {
    showCreditsQr();
  } else {
    closeCredits();
  }
}

function closeCredits() {
  clearTimeout(app.creditsSkipTimer);
  ui.creditsOverlay.hidden = true;
  ui.creditsQr.hidden = true;
  ui.creditsQr.classList.remove("is-visible");
  ui.creditsRoll.classList.remove("is-rolling");
  app.creditsActive = false;
  if (app.creditsFromEnding) {
    app.creditsFromEnding = false;
    ui.storyComplete.hidden = true;
    exitStoryChapter();
  }
}

function readQuickStreak() {
  try {
    return Number(localStorage.getItem(QUICK_STREAK_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveQuickStreak(value) {
  try {
    localStorage.setItem(QUICK_STREAK_KEY, String(value));
  } catch {
    // 当前会话继续。
  }
}

function readLiveOddsPreference() {
  try {
    return localStorage.getItem(LIVE_ODDS_KEY) !== "0";
  } catch {
    return true;
  }
}

function saveLiveOddsPreference(enabled) {
  try {
    localStorage.setItem(LIVE_ODDS_KEY, enabled ? "1" : "0");
  } catch {
    // 当前页面仍然生效。
  }
}

function readDifficultyPreference() {
  try {
    const key = localStorage.getItem(DIFFICULTY_KEY);
    return DIFFICULTIES[key] ? key : DEFAULT_DIFFICULTY;
  } catch {
    return DEFAULT_DIFFICULTY;
  }
}

function saveDifficultyPreference(key) {
  try {
    localStorage.setItem(DIFFICULTY_KEY, key);
  } catch {
    // 当前页面仍然生效。
  }
}

/* ==========================================================================
   故事模式：对话、战斗与结算
   ========================================================================== */

function clearStoryTimers() {
  clearInterval(app.dialogue?.typeTimer);
  clearInterval(app.dialogue?.autoTimer);
  clearTimeout(app.storyHoldTimer);
  clearInterval(app.storyHoldInterval);
  app.storyHoldTimer = null;
  app.storyHoldInterval = null;
  app.storyHoldActive = false;
  if (ui.storyHoldFill) ui.storyHoldFill.style.width = "0%";
}

function openStoryDialogue(lines, onDone) {
  if (!Array.isArray(lines) || lines.length === 0) {
    onDone?.();
    return;
  }
  clearStoryTimers();
  app.dialogue = {
    lines,
    index: 0,
    onDone,
    typing: false,
    typeTimer: null,
    fullText: "",
    charIndex: 0,
    closed: false,
  };
  ui.storyDialogue.hidden = false;
  document.body.classList.add("is-story-dialogue-active");
  screenEls.battle.classList.add("is-story-dialogue");
  ui.storyDialogueChapter.textContent = app.story?.chapter?.label || "故事模式";
  showStoryDialogueLine();
}

function finishDialogueTyping() {
  const d = app.dialogue;
  if (!d?.typing) return;
  clearInterval(d.typeTimer);
  d.typeTimer = null;
  d.typing = false;
  ui.storyLine.textContent = d.fullText;
}

function showStoryDialogueLine() {
  const d = app.dialogue;
  if (!d) return;
  const line = d.lines[d.index];
  ui.storySpeaker.textContent = line.speaker || "旁白";
  ui.storySpeaker.classList.toggle("is-narration", !line.speaker || line.speaker === "旁白");
  ui.storyLine.classList.toggle("is-narration", !line.speaker || line.speaker === "旁白");
  ui.storyDialogueProgress.textContent = `${d.index + 1} / ${d.lines.length}`;
  d.fullText = line.text || "";
  d.charIndex = 0;
  d.typing = true;
  ui.storyLine.textContent = "";
  if (line.effect === "clap") playStoryClapOnce();
  clearInterval(d.typeTimer);
  d.typeTimer = setInterval(() => {
    if (!app.dialogue || app.dialogue.closed) return;
    d.charIndex += 1;
    ui.storyLine.textContent = d.fullText.slice(0, d.charIndex);
    if (d.charIndex >= d.fullText.length) {
      clearInterval(d.typeTimer);
      d.typeTimer = null;
      d.typing = false;
    }
  }, 18);
}

function advanceStoryDialogue({ auto = false } = {}) {
  const d = app.dialogue;
  if (!d || d.closed) return;
  if (d.typing) {
    finishDialogueTyping();
    if (!auto) return;
  }
  d.index += 1;
  if (d.index >= d.lines.length) {
    closeStoryDialogue();
    return;
  }
  showStoryDialogueLine();
}

function closeStoryDialogue() {
  const d = app.dialogue;
  if (!d || d.closed) return;
  d.closed = true;
  clearInterval(d.typeTimer);
  d.typeTimer = null;
  app.dialogue = null;
  ui.storyDialogue.hidden = true;
  document.body.classList.remove("is-story-dialogue-active");
  screenEls.battle.classList.remove("is-story-dialogue");
  const callback = d.onDone;
  callback?.();
}

function hideStoryDialogue() {
  const d = app.dialogue;
  if (d) {
    d.closed = true;
    clearInterval(d.typeTimer);
    clearInterval(d.autoTimer);
  }
  app.dialogue = null;
  ui.storyDialogue.hidden = true;
  document.body.classList.remove("is-story-dialogue-active");
  screenEls.battle.classList.remove("is-story-dialogue");
}

function startStoryHold() {
  if (!app.dialogue || app.storyHoldTimer) return;
  app.storyHoldFired = false;
  app.storyHoldTimer = setTimeout(() => {
    if (!app.dialogue) return;
    app.storyHoldFired = true;
    app.storyHoldActive = true;
    ui.storyHoldFill.style.width = "100%";
    app.storyHoldInterval = setInterval(() => {
      if (!app.dialogue) {
        clearInterval(app.storyHoldInterval);
        app.storyHoldInterval = null;
        app.storyHoldActive = false;
        return;
      }
      advanceStoryDialogue({ auto: true });
    }, 58);
  }, 360);
}

function stopStoryHold() {
  clearTimeout(app.storyHoldTimer);
  clearInterval(app.storyHoldInterval);
  app.storyHoldTimer = null;
  app.storyHoldInterval = null;
  app.storyHoldActive = false;
  if (ui.storyHoldFill) ui.storyHoldFill.style.width = "0%";
}
function storyPlayerAttackSkills() {
  return (app.story?.playerSkills || []).map((sid) => SKILLS[sid]).filter((sk) => sk?.type === "ATK");
}

function bossPhaseSkillSet(phase) {
  if (phase >= 3) return SKILL_ORDER;
  if (phase === 2) return [1, 2, 3, 4, 5, 6, 7, 10, 15, 16, 17, 18, 19, 11, 13, 21];
  return [1, 2, 9, 11, 14];
}

function storyActionAllowed(action) {
  const sk = SKILLS[action.sid];
  if (!sk) return false;
  if (sk.id === 24 && (!app.story?.boss || (app.story.boss.phase || 1) >= 3)) return true;
  if (app.story?.boss && !bossPhaseSkillSet(app.story.boss.phase || 1).includes(sk.id)) return false;
  const playerSkills = (app.story?.playerSkills || []).map((sid) => SKILLS[sid]).filter(Boolean);
  if (sk.type === "ATK") {
    return playerSkills.some((def) => defValid(def, sk));
  }
  if (["NORM", "DRAIN"].includes(sk.type)) {
    const attacks = storyPlayerAttackSkills();
    return attacks.some((atk) => defValid(sk, atk));
  }
  if (sk.type === "COUNTER") {
    return playerSkills.some((def) => def.type === "DRAIN");
  }
  return true;
}

function filteredStoryActionList(game) {
  const me = game.players[1];
  return legalActions(me).filter((action) => storyActionAllowed(action) && canAfford(me, SKILLS[action.sid], action.n));
}

const STORY_OPPONENT_COLORS = {
  "paper-man": "214, 198, 164",
  guards: "201, 145, 84",
  "old-ticket": "196, 123, 62",
  "wash-apprentice": "101, 170, 162",
  "ding-san": "176, 125, 78",
  "bai-lu-1": "143, 170, 204",
  "zhaoying": "163, 143, 201",
  "drum-team": "190, 123, 94",
  "drum-granny": "204, 104, 80",
  "qing-disciple": "117, 184, 153",
  "qing-lin": "90, 168, 132",
  "ledger-shadow": "170, 163, 145",
  "bai-lu-2": "143, 170, 204",
  "shu-shu": "100, 150, 190",
  "green-jie": "94, 164, 96",
};

function applyOpponentColor(opponent) {
  if (!ui.aiHud) return;
  const rgb = opponent ? (STORY_OPPONENT_COLORS[opponent.id] || "214, 109, 89") : "214, 109, 89";
  ui.aiHud.style.setProperty("--opponent-rgb", rgb);
}

function playerThreatensUnblockableFatal(game) {
  if (!(app.story?.playerSkills || []).includes(3)) return false;
  const player = game.players[0];
  if ((player.pt || 0) < 6) return false;
  const me = game.players[1];
  const defenses = legalActions(me)
    .map((action) => SKILLS[action.sid])
    .filter((sk) => sk && ["NORM", "DRAIN", "COUNTER"].includes(sk.type));
  return !defenses.some((def) => defValid(def, SKILLS[3]));
}

function chooseStoryAction(opponent, game) {
  if (app.story?.aiMode === "nash") {
    if (!app.tables?.policy) throw new Error("纳什策略表尚未装载");
    if (app.story?.boss && app.tables?.bossPolicy) {
      return chooseBossAction(
        game,
        app.tables.bossPolicy,
        app.story.boss.phase || 1,
        Math.random,
        app.difficulty,
      );
    }
    const playerOpGain = game.players[0]?.opGain || 0;
    if (!app.story?.boss && app.tables?.storyPolicy) {
      return chooseStoryPolicyAction(
        game,
        app.tables.storyPolicy,
        Math.min(2, Math.max(0, playerOpGain)),
        Math.random,
        app.difficulty,
        { capPlayerPoints: playerThreatensUnblockableFatal(game) },
      );
    }
    for (let attempt = 0; attempt < 48; attempt += 1) {
      const action = chooseAiAction(game, app.tables.policy, Math.random, app.difficulty);
      if (storyActionAllowed(action)) return action;
    }
    const allowed = filteredStoryActionList(game);
    const fallback = allowed[Math.floor(Math.random() * allowed.length)] || { sid: 9, n: 1 };
    return { ...fallback, probability: 1 / Math.max(1, allowed.length), tableHit: false, source: "story-filtered" };
  }
  const me = game.players[1];
  const deck = opponent?.deck || [];
  const legal = deck
    .map((entry) => ({ ...entry, skill: SKILLS[entry.sid] }))
    .filter((entry) => entry.skill && canAfford(me, entry.skill, entry.n || 1) && (entry.n || 1) <= maxHits(me, entry.skill))
    .filter((entry) => storyActionAllowed({ sid: entry.sid, n: entry.n || 1 }));
  if (legal.length === 0) {
    const allowed = filteredStoryActionList(game);
    const fallback = allowed[Math.floor(Math.random() * allowed.length)] || { sid: 9, n: 1 };
    return { ...fallback, probability: 1 / Math.max(1, allowed.length), source: "story-fallback", tableHit: false };
  }
  const difficulty = getDifficulty(app.difficulty);
  const total = legal.reduce((sum, entry) => sum + Math.max(0, entry.weight || 1), 0);
  if (Math.random() < difficulty.mistakeChance) {
    const entry = legal[Math.floor(Math.random() * legal.length)];
    return { sid: entry.sid, n: entry.n || 1, probability: 1 / legal.length, source: "story-mistake", tableHit: true };
  }
  let roll = Math.random() * total;
  for (const entry of legal) {
    roll -= Math.max(0, entry.weight || 1);
    if (roll <= 0) {
      return { sid: entry.sid, n: entry.n || 1, probability: (entry.weight || 1) / total, source: "story", tableHit: true };
    }
  }
  const last = legal[legal.length - 1];
  return { sid: last.sid, n: last.n || 1, probability: (last.weight || 1) / total, source: "story", tableHit: true };
}

function startStoryBattle(opponent, aiMode = "deck") {
  app.storyBattle = opponent;
  if (app.story) app.story.aiMode = aiMode;
  hideStoryDialogue();
  ui.storyBattleStart.hidden = true;
  ui.bossPhaseOverlay.hidden = true;
  screenEls.battle.classList.remove("is-story-dialogue", "is-story-battle-intro");
  startBattle({ storyOpponent: opponent });
}

async function playStoryVictoryTransition(note = "记忆回流") {
  if (!ui.storyVictory) return;
  ui.storyVictoryNote.textContent = note;
  ui.storyVictory.hidden = false;
  ui.storyVictory.classList.remove("is-leaving");
  // 强制一次布局，重启动画。
  void ui.storyVictory.offsetWidth;
  ui.storyVictory.classList.add("is-visible");
  audio.result(0);
  await sleep(680);
  ui.storyVictory.classList.add("is-leaving");
  await sleep(150);
  ui.storyVictory.hidden = true;
  ui.storyVictory.classList.remove("is-visible", "is-leaving");
}

function showStoryContinue() {
  app.storyContinue = true;
  ui.storyContinue.hidden = false;
  requestAnimationFrame(() => ui.storyContinueBtn.focus({ preventScroll: true }));
}

function continueStory() {
  if (!app.storyContinue) return;
  app.storyContinue = false;
  ui.storyContinue.hidden = true;
  advanceStoryStep();
}

function updateBossLives() {
  const boss = app.story?.boss;
  if (!boss) {
    ui.bossLives.hidden = true;
    return;
  }
  ui.bossLives.hidden = false;
  ui.bossLivesCount.textContent = String(boss.lives);
  ui.bossPhase.textContent = `第 ${boss.phase} 阶段`;
  ui.bossLivesDots.innerHTML = "";
  for (let i = 0; i < boss.total; i += 1) {
    const dot = document.createElement("i");
    dot.classList.toggle("is-empty", i >= boss.lives);
    ui.bossLivesDots.append(dot);
  }
}

const BOSS_PHASE_LINES = {
  2: "你学会了很多。现在让我看看，哪一招不是你借来的。",
  3: "最后一命，不计输赢。只计你是否还愿意拍下去。",
};

function showBossPhaseTransition(phase) {
  ui.bossPhaseTitle.textContent = phase === 3 ? "第三阶段" : "第二阶段";
  ui.bossPhaseLine.textContent = BOSS_PHASE_LINES[phase] || "";
  ui.bossPhaseHeal.textContent = "生命 +1 · 点数 +2 · 免单 +1";
  ui.bossPhaseMove.textContent = phase === 3
    ? "Boss 出招方式改变 · 结 +3 费 · 最后一盒 4.5"
    : "Boss 出招方式改变 · 结 +2 费";
  ui.bossPhaseOverlay.hidden = false;
  ui.bossPhaseOverlay.classList.remove("is-active");
  void ui.bossPhaseOverlay.offsetWidth;
  ui.bossPhaseOverlay.classList.add("is-active");
  audio.battleStart();
  return new Promise((resolve) => {
    app.bossPhaseResolve = resolve;
    requestAnimationFrame(() => ui.bossPhaseContinue.focus({ preventScroll: true }));
  });
}

function continueBossPhase() {
  if (!app.bossPhaseResolve) return;
  const resolve = app.bossPhaseResolve;
  app.bossPhaseResolve = null;
  ui.bossPhaseOverlay.classList.remove("is-active");
  ui.bossPhaseOverlay.hidden = true;
  resolve();
}

function bossPhaseForLives(lives) {
  return lives <= 4 ? 3 : lives <= 8 ? 2 : 1;
}

function bossLifeHp(lives, phase) {
  if (phase >= 3) return lives === 1 ? 4.5 : 3;
  return 2;
}

async function handleBossLifeWin() {
  const boss = app.story?.boss;
  if (!boss) return;
  boss.lives -= 1;
  updateBossLives();
  const game = app.game;
  const player = game.players[0];
  const ai = game.players[1];
  if (boss.lives <= 0) {
    ui.bossLives.hidden = true;
    app.story.stepIndex += 1;
    await playStoryVictoryTransition();
    showStoryContinue();
    return;
  }
  const phaseChanged = boss.lives === 8 || boss.lives === 4;
  boss.phase = bossPhaseForLives(boss.lives);
  const lifeHp = bossLifeHp(boss.lives, boss.phase);
  ai.hp = lifeHp;
  ai.maxHp = lifeHp;
  ai.pt = 2;
  ai.tk = 1;
  ai.opGain = boss.phase - 1;
  ai.dead = false;
  game.over = false;
  game.winner = null;
  if (phaseChanged) {
    player.hp = Math.min(player.maxHp || 6, player.hp + 1);
    player.pt = Math.min(ptMaxFor(player), player.pt + 2);
    player.tk += 1;
    app.busy = false;
    ui.phase.textContent = "等待出招";
    renderAll();
    updateBossLives();
    await showBossPhaseTransition(boss.phase);
    return;
  }
  app.busy = false;
  ui.phase.textContent = "等待出招";
  renderAll();
  await sleep(480);
}

async function finishHiddenEnding() {
  const chapter = app.story?.chapter;
  if (!chapter || !app.story?.boss) return;
  clearRewardRevealTimers();
  ui.storyUpgradeReveal.hidden = true;
  app.story.boss.lives = 0;
  updateBossLives();
  ui.bossLives.hidden = true;
  const firstClear = !chapterCompleted(app.storyProgress, chapter.id);
  if (!app.storyProgress.completed.includes(chapter.id)) {
    app.storyProgress.completed.push(chapter.id);
  }
  if (firstClear) applyChapterRewards(app.storyProgress, chapter);
  app.storyProgress.ending = "name";
  persistStoryProgress({ quiet: true });
  markGameCleared();
  unlockAchievement("not-counted");
  ui.storyFail.hidden = true;
  ui.storyEnding.hidden = true;
  app.storyContinue = false;
  ui.storyContinue.hidden = true;
  await playStoryVictoryTransition("同归于尽 · 隐藏结局");
  ui.storyComplete.classList.add("is-hidden-ending");
  ui.storyCompleteTitle.textContent = "《回声的名字》";
  ui.storyCompleteCopy.textContent = "最后一个留样盒和你同时归零。绿厅的灯没有熄，账本自己翻到空白页。你回到旧礼堂时，阿结第一次叫出你的名字。";
  ui.storyUnlockPreviews.hidden = true;
  ui.storyUnlockPreviews.innerHTML = "";
  ui.storyRewardList.innerHTML = "";
  const memory = document.createElement("span");
  memory.textContent = `隐藏结局 · 记忆碎片 ${app.storyProgress.memories.length} 枚`;
  ui.storyRewardList.append(memory);
  ui.storyCompleteBack.textContent = "通关游戏";
  ui.storyComplete.hidden = false;
}

async function handleStoryBattleEnd(result) {
  if (!app.story) return;
  if (result.winner === 0) {
    if (app.storyBattle?.boss && app.story.boss) {
      await handleBossLifeWin();
      return;
    }
    app.story.stepIndex += 1;
    await playStoryVictoryTransition();
    showStoryContinue();
    return;
  }
  if (result.winner === "draw" && app.storyBattle?.boss && app.story.boss?.lives === 1) {
    await finishHiddenEnding();
    return;
  }
  ui.storyFailTitle.textContent = result.winner === "draw" ? "这一场仍然没有结" : "你输掉了这一场";
  ui.storyFailCopy.textContent = "对手还坐在原位。你可以重试本场，或退出章节回到章节选择。";
  app.storyContinue = false;
  ui.storyContinue.hidden = true;
  ui.storyFail.hidden = false;
}

function retryStoryBattle() {
  ui.storyFail.hidden = true;
  ui.storyContinue.hidden = true;
  app.storyContinue = false;
  if (!app.story || !app.storyBattle) return;
  startStoryBattle(app.storyBattle, app.story.aiMode || "deck");
}

function showStoryEnding() {
  ui.storyEnding.hidden = false;
}

function chooseStoryEnding(key) {
  const endings = {
    new: {
      title: "《新账》",
      copy: "你拿起笔，在签收单上写下名字。绿色怪捷把账本推给你。绿厅重新亮灯，绿色餐箱继续叠在墙角。",
    },
    unsettled: {
      title: "《未结》",
      copy: "你放下笔，把签收单翻到空白面。绿厅的灯一排排熄灭；第二天，旧区门口的供应商公告换了。",
    },
    name: {
      title: "《回声的名字》",
      copy: "你抬起手，又拍了两下。绿厅的瓷砖一块块暗下去，你回到旧礼堂。阿结第一次叫出你的名字。",
    },
  };
  const ending = endings[key] || endings.unsettled;
  app.storyProgress.ending = key;
  persistStoryProgress({ quiet: true });
  markGameCleared();
  clearRewardRevealTimers();
  ui.storyUpgradeReveal.hidden = true;
  ui.storyEnding.hidden = true;
  ui.storyComplete.classList.remove("is-hidden-ending");
  ui.storyCompleteTitle.textContent = ending.title;
  ui.storyCompleteCopy.textContent = ending.copy;
  ui.storyUnlockPreviews.hidden = true;
  ui.storyUnlockPreviews.innerHTML = "";
  ui.storyRewardList.innerHTML = "";
  const memory = document.createElement("span");
  memory.textContent = `记忆碎片 ${app.storyProgress.memories.length} 枚`;
  ui.storyRewardList.append(memory);
  ui.storyCompleteBack.textContent = "通关游戏";
  ui.storyComplete.hidden = false;
}

function clearRewardRevealTimers() {
  for (const timer of app.rewardRevealTimers) clearTimeout(timer);
  app.rewardRevealTimers = [];
}

function chapterUpgradeItems(chapter) {
  if (!chapter?.rewards) return [];
  const items = [];
  for (const sid of chapter.rewards.skills || []) {
    const sk = SKILLS[sid];
    if (!sk) continue;
    items.push({
      kind: "skill",
      tag: "新招式",
      title: sk.name,
      detail: `${costText(sk)} · ${TYPE_META[sk.type].label}`,
    });
  }
  const bonuses = chapter.rewards.bonuses || {};
  const bonusMeta = {
    hp: { kind: "hp", tag: "生命", title: "生命上限 +1", detail: "之后每章以更高生命开场" },
    pt: { kind: "pt", tag: "点数", title: "初始点数 +1", detail: "每场战斗开局多 1 点" },
    tk: { kind: "tk", tag: "免单", title: "初始免单 +1", detail: "每场战斗开局多 1 张免单" },
    opGain: { kind: "op", tag: "结", title: "结的收益 +1", detail: "每次使用「结」额外获得 1 点" },
  };
  for (const key of ["hp", "pt", "tk", "opGain"]) {
    const value = Number(bonuses[key]) || 0;
    if (value <= 0) continue;
    const meta = bonusMeta[key];
    items.push({ ...meta, detail: `${meta.detail}（+${value}）` });
  }
  return items;
}

function renderChapterUpgrades(chapter, firstClear) {
  if (!ui.storyUpgradeReveal) return;
  clearRewardRevealTimers();
  ui.storyUpgradeList.replaceChildren();
  const items = firstClear ? chapterUpgradeItems(chapter) : [];
  ui.storyUpgradeReveal.hidden = items.length === 0;
  if (!items.length) return;
  ui.storyUpgradeCount.textContent = `本章 ${items.length} 项提升`;
  items.forEach((item, index) => {
    const timer = setTimeout(() => {
      const row = document.createElement("div");
      row.className = "upgrade-item";
      row.dataset.kind = item.kind;
      row.innerHTML = `
        <span class="upgrade-item-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="upgrade-item-copy"><b>${item.title}</b><small>${item.detail}</small></span>
        <span class="upgrade-item-tag">${item.tag}</span>
      `;
      ui.storyUpgradeList.append(row);
      requestAnimationFrame(() => row.classList.add("is-visible"));
      audio.ui("toggle");
    }, 180 + index * 220);
    app.rewardRevealTimers.push(timer);
  });
}

function finishStoryChapter() {
  if (!app.story) return;
  const chapter = app.story.chapter;
  ui.storyComplete.classList.remove("is-hidden-ending");
  const firstClear = !chapterCompleted(app.storyProgress, chapter.id);
  if (!app.storyProgress.completed.includes(chapter.id)) {
    app.storyProgress.completed.push(chapter.id);
  }
  if (firstClear) {
    applyChapterRewards(app.storyProgress, chapter);
  }
  persistStoryProgress({ quiet: true });
  if (chapter.isFinale) {
    showStoryEnding();
    return;
  }
  const nextChapter = chapter.next ? getStoryChapter(chapter.next) : null;
  const upgradeItems = firstClear ? chapterUpgradeItems(chapter) : [];
  ui.storyCompleteTitle.textContent = `${chapter.order}完成`;
  ui.storyCompleteCopy.textContent = nextChapter
    ? `${nextChapter.order}「${nextChapter.title}」已解锁。${upgradeItems.length ? ` 获得 ${upgradeItems.length} 项提升。` : ""}`
    : `全部章节完成。${upgradeItems.length ? ` 获得 ${upgradeItems.length} 项提升。` : ""}`;
  ui.storyRewardList.innerHTML = "";
  ui.storyUpgradeReveal.hidden = true;
  ui.storyUpgradeList.replaceChildren();
  ui.storyUnlockPreviews.innerHTML = "";
  ui.storyUnlockPreviews.hidden = true;
  const newSkills = firstClear ? (chapter.rewards?.skills || []) : [];
  if (app.playerType === "new" && newSkills.length) {
    ui.storyUnlockPreviews.hidden = false;
    for (const sid of newSkills) {
      const sk = SKILLS[sid];
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "story-unlock-chip";
      chip.append(createSkillPreview(sk, true));
      const label = document.createElement("span");
      label.textContent = `${sk.name} · 点击看演示`;
      chip.append(label);
      chip.addEventListener("click", () => openSkillDetail(newSkills, newSkills.indexOf(sid)));
      ui.storyUnlockPreviews.append(chip);
    }
  }
  const rewardLines = [];
  if (firstClear) {
    for (const memory of chapter.rewards?.memories || []) {
      rewardLines.push(`记忆碎片 · ${memory}`);
    }
    if (chapter.rewards?.text && upgradeItems.length === 0) rewardLines.push(chapter.rewards.text);
  } else {
    rewardLines.push("本章已完成 · 重复挑战不重复发放奖励");
  }
  for (const line of rewardLines) {
    const row = document.createElement("span");
    row.textContent = line;
    ui.storyRewardList.append(row);
  }
  renderChapterUpgrades(chapter, firstClear);
  ui.storyCompleteBack.textContent = "返回章节选择";
  ui.storyComplete.hidden = false;
}

function exitStoryChapter() {
  if (app.busy) {
    toast("本回合正在结算，请稍候。");
    return;
  }
  clearRewardRevealTimers();
  clearTimeout(app.creditsTimer);
  hideStoryDialogue();
  stopStoryHold();
  ui.storyFail.hidden = true;
  ui.storyComplete.hidden = true;
  ui.storyComplete.classList.remove("is-hidden-ending");
  ui.storyContinue.hidden = true;
  ui.storyBattleStart.hidden = true;
  ui.battleTransition.hidden = true;
  ui.bossPhaseOverlay.hidden = true;
  app.storyContinue = false;
  app.pendingBattleStep = null;
  app.game = null;
  app.story = null;
  app.storyBattle = null;
  app.mode = "versus";
  if (ui.bossLives) ui.bossLives.hidden = true;
  if (ui.bossBackdrop) ui.bossBackdrop.hidden = true;
  screenEls.battle.classList.remove("is-story", "is-story-dialogue", "is-story-battle-intro", "has-boss-backdrop");
  screenEls.battle.dataset.storyScene = "";
  openStoryHub();
}

function requestExitStoryChapter() {
  if (!app.story) {
    openStoryHub();
    return;
  }
  if (app.busy) {
    toast("本回合正在结算，请稍候。");
    return;
  }
  openConfirm({
    title: "退出这一章？",
    text: "本章尚未完成的进度不会保存。已完成的章节进度会自动保存。",
    okText: "退出章节",
    cancelText: "继续留在这里",
    onOk: () => exitStoryChapter(),
  });
}



/* ==========================================================================
   新手教程、规则与招式动画
   ========================================================================== */

function readPlayerType() {
  try {
    const value = localStorage.getItem(PLAYER_TYPE_KEY);
    return value === "new" || value === "old" ? value : null;
  } catch {
    return null;
  }
}

function savePlayerType(type) {
  try {
    localStorage.setItem(PLAYER_TYPE_KEY, type);
  } catch {
    // 当前页面仍然生效。
  }
}

function choosePlayerType(type) {
  app.playerType = type;
  savePlayerType(type);
  ui.playerTypeOverlay.hidden = true;
  if (type === "new") openTutorial();
}

function openTutorial() {
  ui.storyTutorial.hidden = false;
  ui.tutorialSkillStrip.innerHTML = "";
  for (const sid of [1, 2, 9, 11, 14]) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "story-unlock-chip";
    chip.dataset.skillId = String(sid);
    chip.append(createSkillPreview(SKILLS[sid], true));
    const label = document.createElement("span");
    label.textContent = SKILLS[sid].name;
    chip.append(label);
    chip.addEventListener("click", () => openSkillDetail([1, 2, 9, 11, 14], [1, 2, 9, 11, 14].indexOf(sid)));
    ui.tutorialSkillStrip.append(chip);
  }
}

function closeTutorial() {
  ui.storyTutorial.hidden = true;
}

function createSkillPreview(sk, mini = false) {
  const el = document.createElement("div");
  el.className = `skill-preview${mini ? " is-mini" : ""}`;
  el.dataset.type = sk.type;
  el.dataset.sid = String(sk.id);
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <span class="preview-player"><i class="preview-player-orb"></i><b>你</b></span>
    <span class="preview-opponent"><i class="preview-opponent-orb"></i><b>对手</b></span>
    <span class="preview-projectile"></span>
    <span class="preview-incoming"></span>
    <span class="preview-impact"></span>
    <span class="preview-shield"></span>
    <span class="preview-link"></span>
    <span class="preview-aura"></span>
    <span class="preview-bolt"></span>
    <span class="preview-slash"></span>
    <span class="preview-shock"></span>
    <span class="preview-shards"><i></i><i></i><i></i></span>
    <span class="preview-wind"></span>
    <span class="preview-dragon"></span>
    <span class="preview-nuke"></span>
    <span class="preview-vortex"></span>
  `;
  return el;
}

function renderSkillDetail() {
  const list = app.skillDetailList;
  const sk = SKILLS[list[app.skillDetailIndex]];
  if (!sk) return;
  ui.skillDetailPreview.innerHTML = "";
  ui.skillDetailPreview.append(createSkillPreview(sk));
  ui.skillDetailLabel.textContent = `SKILL ${String(sk.id).padStart(2, "0")} · ${TYPE_META[sk.type].label}`;
  ui.skillDetailName.textContent = sk.name;
  ui.skillDetailDesc.textContent = `${describeSkill(sk)} ${costText(sk)}。`;
  ui.skillDetailPrev.disabled = app.skillDetailIndex <= 0;
  ui.skillDetailNext.disabled = app.skillDetailIndex >= list.length - 1;
}

function openSkillDetail(list, index = 0) {
  app.skillDetailList = [...list];
  app.skillDetailIndex = Math.max(0, Math.min(index, list.length - 1));
  ui.skillDetailOverlay.hidden = false;
  renderSkillDetail();
}

function closeSkillDetail() {
  ui.skillDetailOverlay.hidden = true;
}

function renderGuide() {
  if (!ui.guideRules) return;
  ui.guideRules.innerHTML = `
    <div class="guide-rule"><b>拍两下</b><p>每回合选择一式出招。先拍手，再比较双方招式与资源；攻击、防御、运营、吸费、反制互相克制。</p></div>
    <div class="guide-rule"><b>资源</b><p>点数用于出招，免单可直接支付一次免单招式。血量先归零的一方输掉本场。</p></div>
    <div class="guide-rule"><b>故事模式</b><p>每章入场招式固定，不会因为通关后面章节而解锁到前面。章节选择、难度、存档与长按空格跳过都在故事模式内。</p></div>
  `;
  ui.guideSkills.innerHTML = "";
  for (const sid of SKILL_ORDER) {
    const sk = SKILLS[sid];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "guide-skill-card";
    card.dataset.skillId = String(sid);
    card.append(createSkillPreview(sk, true));
    const name = document.createElement("b");
    name.textContent = sk.name;
    const meta = document.createElement("small");
    meta.textContent = `${costText(sk)} · ${TYPE_META[sk.type].label}`;
    card.append(name, meta);
    card.addEventListener("click", () => startGuideDemo(sid));
    ui.guideSkills.append(card);
  }
}

function openGuide() {
  renderGuide();
  showScreen("guide");
}

function startGuideDemo(sid) {
  if (!SKILLS[sid]) return;
  closeSkillDetail();
  startBattle({ guideSkill: sid });
  showScreen("battle");
}

function createEmptyStorySlots() {
  return [null, null, null];
}

function readStorySlots() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORY_SLOTS_KEY) || "[]");
    const slots = createEmptyStorySlots();
    if (Array.isArray(parsed)) {
      for (let i = 0; i < 3; i += 1) {
        const raw = parsed[i];
        if (raw && raw.progress) {
          slots[i] = {
            updatedAt: Number(raw.updatedAt) || 0,
            difficulty: DIFFICULTIES[raw.difficulty] ? raw.difficulty : DEFAULT_DIFFICULTY,
            progress: normalizeStoryProgress(raw.progress),
          };
        }
      }
    }
    return slots;
  } catch {
    return createEmptyStorySlots();
  }
}

function writeStorySlots() {
  try {
    localStorage.setItem(STORY_SLOTS_KEY, JSON.stringify(app.storySlots));
  } catch {
    // 隐私模式下只在当前页面保留。
  }
}

function readStoryActiveSlot() {
  try {
    const value = Number(localStorage.getItem(STORY_ACTIVE_KEY));
    return value >= 1 && value <= 3 ? value : 1;
  } catch {
    return 1;
  }
}

function saveStoryActiveSlot() {
  try {
    localStorage.setItem(STORY_ACTIVE_KEY, String(app.storySlot));
  } catch {
    // 忽略。
  }
}

function storySlotData(index = app.storySlot - 1) {
  return app.storySlots[index] || null;
}

function storySlotSummary(slot) {
  if (!slot) return "空档";
  const progress = normalizeStoryProgress(slot.progress);
  if (chapterCompleted(progress, "finale")) return "全章完成";
  for (const id of ["chapter6", "chapter5", "chapter4", "chapter3", "chapter2", "chapter1", "prologue"]) {
    if (chapterCompleted(progress, id)) return `${getStoryChapter(id)?.order || id}完成`;
  }
  return "故事开始";
}

function storySlotTime(slot) {
  if (!slot?.updatedAt) return "尚未保存";
  const date = new Date(slot.updatedAt);
  return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function loadStorySlot(index) {
  app.storySlot = index;
  const slot = storySlotData(index - 1);
  app.storyProgress = slot ? normalizeStoryProgress(slot.progress) : createStoryProgress();
  if (slot?.difficulty && DIFFICULTIES[slot.difficulty]) {
    app.difficulty = slot.difficulty;
    applyDifficulty();
  }
  saveStoryActiveSlot();
  renderStoryHub();
}

function persistStoryProgress({ quiet = false } = {}) {
  const index = app.storySlot - 1;
  app.storySlots[index] = {
    updatedAt: Date.now(),
    difficulty: app.difficulty,
    progress: normalizeStoryProgress(app.storyProgress),
  };
  writeStorySlots();
  if (!quiet) toast(`已保存到存档 ${app.storySlot}。`);
  renderStorySlotBar();
}

function resetStorySlot() {
  app.storySlots[app.storySlot - 1] = null;
  app.storyProgress = createStoryProgress();
  writeStorySlots();
  renderStoryHub();
  toast(`存档 ${app.storySlot} 已清空。`);
}

function storyChapterStatus(chapter) {
  if (chapterCompleted(app.storyProgress, chapter.id)) return { label: "已完成", state: "complete" };
  if (!chapterUnlocked(app.storyProgress, chapter.id)) {
    if (app.debugEnabled) return { label: "DEBUG", state: "ready" };
    return { label: "未解锁", state: "locked" };
  }
  return { label: "可挑战", state: "ready" };
}

function renderStorySlotBar() {
  if (!ui.storySlots) return;
  ui.storySlots.innerHTML = "";
  for (let i = 1; i <= 3; i += 1) {
    const slot = storySlotData(i - 1);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `story-slot${i === app.storySlot ? " is-active" : ""}${slot ? "" : " is-empty"}`;
    button.dataset.storySlot = String(i);
    button.setAttribute("aria-pressed", String(i === app.storySlot));
    button.innerHTML = `
      <span class="story-slot-index">0${i}</span>
      <span class="story-slot-copy"><b>存档 ${i}</b><small>${storySlotSummary(slot)}</small></span>
      <span class="story-slot-time">${storySlotTime(slot)}</span>
    `;
    ui.storySlots.append(button);
  }
}

function renderStoryChapters() {
  if (!ui.storyChapters) return;
  ui.storyChapters.innerHTML = "";
  const unlockedIndexes = STORY_CHAPTERS
    .map((chapter, index) => (chapterUnlocked(app.storyProgress, chapter.id) ? index : -1))
    .filter((index) => index >= 0);
  const lastUnlocked = unlockedIndexes.length ? Math.max(...unlockedIndexes) : 0;
  const nextLocked = lastUnlocked + 1;
  STORY_CHAPTERS.forEach((chapter, index) => {
    const status = storyChapterStatus(chapter);
    const card = document.createElement("button");
    card.type = "button";
    card.className = `story-chapter-card is-${status.state}`;
    card.dataset.chapter = chapter.id;
    card.disabled = status.state === "locked";
    const showName = app.debugEnabled || status.state !== "locked" || index === nextLocked;
    card.innerHTML = `
      <span class="story-chapter-no">${String(index + 1).padStart(2, "0")}</span>
      <span class="story-chapter-kicker">${showName ? chapter.order : "LOCKED"}</span>
      <strong>${showName ? chapter.title : "未解锁"}</strong>
      <small>${showName ? chapter.summary : "完成上一章后解锁"}</small>
      <span class="story-chapter-state">${status.label}</span>
    `;
    ui.storyChapters.append(card);
  });
}

function renderStoryHub() {
  renderStorySlotBar();
  renderStoryChapters();
  const slot = storySlotData();
  const p = normalizeStoryProgress(app.storyProgress);
  const doneFinale = chapterCompleted(p, "finale");
  const lastCompleted = ["chapter6", "chapter5", "chapter4", "chapter3", "chapter2", "chapter1", "prologue"]
    .find((id) => chapterCompleted(p, id));
  if (ui.storyProgressNote) {
    const base = doneFinale
      ? "当前存档：全章完成"
      : lastCompleted
        ? `当前存档：${getStoryChapter(lastCompleted)?.order || lastCompleted}完成`
        : "当前存档：故事待开始";
    ui.storyProgressNote.textContent = `${base}${p.memories.length ? ` · 记忆碎片 ${p.memories.length}` : ""}${app.debugEnabled ? " · DEBUG：全章节可选" : ""}`;
  }
  if (slot) {
    app.storyProgress = p;
  }
}

function openStoryHub() {
  app.storySlots = readStorySlots();
  app.storySlot = readStoryActiveSlot();
  const slot = storySlotData();
  app.storyProgress = slot ? normalizeStoryProgress(slot.progress) : createStoryProgress();
  if (slot?.difficulty && DIFFICULTIES[slot.difficulty]) {
    app.difficulty = slot.difficulty;
    applyDifficulty();
  }
  app.mode = "versus";
  renderStoryHub();
  showScreen("story");
  if (!app.playerType) ui.playerTypeOverlay.hidden = false;
}

function openStoryDifficulty(chapterId) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter || !chapter.playable) return;
  if (!app.debugEnabled && !chapterUnlocked(app.storyProgress, chapter.id)) {
    toast(`先完成${chapter.id === "chapter1" ? "序章" : "上一章"}。`);
    return;
  }
  app.storyPendingChapter = chapter.id;
  ui.storyDifficultyTitle.textContent = "选择难度";
  ui.storyDifficultyCopy.textContent = chapter.label;
  ui.storyDifficulty.hidden = false;
  applyStoryDifficultySelection();
}

function closeStoryDifficulty() {
  ui.storyDifficulty.hidden = true;
  app.storyPendingChapter = null;
}

function applyStoryDifficultySelection() {
  if (!ui.storyDifficultyGrid) return;
  const mode = getDifficulty(app.difficulty);
  for (const button of ui.storyDifficultyGrid.querySelectorAll("[data-story-difficulty]")) {
    const selected = button.dataset.storyDifficulty === mode.key;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
  ui.storyDifficultyNote.textContent = `${mode.label} · ${mode.desc}`;
}

async function beginStoryChapter(chapterId, difficulty) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter || !chapter.playable) return;
  const needsNash = chapter.steps.some((step) => step.type === "battle" && step.ai === "nash");
  if (needsNash && !app.tables?.policy) {
    const ready = await loadTables();
    if (!ready) return;
  }
  app.difficulty = getDifficulty(difficulty).key;
  saveDifficultyPreference(app.difficulty);
  closeStoryDifficulty();
  app.mode = "story";
  const entry = storyEntryState(chapter.id);
  app.story = {
    chapter,
    stepIndex: 0,
    playerSkills: entry.skills,
    entryBonuses: entry.bonuses,
    progress: app.storyProgress,
    battleCount: chapter.steps.filter((step) => step.type === "battle").length,
    clapPlayed: false,
  };
  app.storyContinue = false;
  app.pendingBattleStep = null;
  app.battleTransitionBusy = false;
  ui.storyContinue.hidden = true;
  ui.storyBattleStart.hidden = true;
  ui.battleTransition.hidden = true;
  ui.bossPhaseOverlay.hidden = true;
  app.game = null;
  app.busy = false;
  hideStoryDialogue();
  ui.storyFail.hidden = true;
  ui.storyComplete.hidden = true;
  screenEls.battle.classList.add("is-story");
  screenEls.battle.classList.remove("is-story-dialogue");
  ui.battleModeText.textContent = `STORY · ${chapter.order}`;
  ui.battleTitle.textContent = chapter.title;
  ui.aiName.textContent = "剧情对手";
  ui.aiSide.textContent = "STORY";
  ui.aiOrbName.textContent = "AI";
  ui.aiOrbSub.textContent = "STORY";
  setStoryScene(chapter.scene);
  showScreen("battle");
  advanceStoryStep();
}

function setStoryScene(scene) {
  screenEls.battle.dataset.storyScene = scene || "prologue";
  if (app.story) app.story.scene = scene || "prologue";
}

function advanceStoryStep() {
  if (!app.story) return;
  const { chapter } = app.story;
  const step = chapter.steps[app.story.stepIndex];
  if (!step) {
    finishStoryChapter();
    return;
  }
  setStoryScene(step.scene || chapter.scene);
  if (step.type === "dialogue") {
    screenEls.battle.classList.add("is-story-dialogue");
    openStoryDialogue(step.lines, () => {
      screenEls.battle.classList.remove("is-story-dialogue");
      app.story.stepIndex += 1;
      advanceStoryStep();
    });
    return;
  }
  if (step.type === "battle") {
    screenEls.battle.classList.remove("is-story-dialogue");
    showStoryBattleStart(step);
  }
}

function showStoryBattleStart(step) {
  app.pendingBattleStep = step;
  screenEls.battle.classList.add("is-story-battle-intro");
  setStoryScene(step.scene || app.story?.chapter?.scene);
  ui.storyBattleStartTitle.textContent = step.opponent?.boss ? "绿厅 · 最终战" : "战斗即将开始";
  ui.storyBattleStartCopy.textContent = step.opponent?.boss
    ? "十二个留样盒已经摆好。绿色怪捷在验收台后等你。"
    : `${step.opponent?.name || "对手"}已在场中等待。`;
  ui.storyBattleStartBtn.innerHTML = step.opponent?.boss
    ? "进入绿厅 <span>→</span>"
    : "战斗开始 <span>→</span>";
  ui.storyBattleStart.hidden = false;
  requestAnimationFrame(() => ui.storyBattleStartBtn.focus({ preventScroll: true }));
}

async function playBattleTransition(boss = false) {
  app.battleTransitionBusy = true;
  ui.battleTransition.hidden = false;
  ui.battleTransition.classList.toggle("is-boss", boss);
  ui.battleTransitionCopy.textContent = boss ? "绿厅 · 最终战" : "战斗开始";
  void ui.battleTransition.offsetWidth;
  ui.battleTransition.classList.add("is-active");
  if (boss) audio.bossStart(); else audio.battleStart();
  await sleep(boss ? 2200 : 900);
  ui.battleTransition.classList.remove("is-active");
  ui.battleTransition.hidden = true;
  app.battleTransitionBusy = false;
}

async function beginPendingBattle() {
  if (app.battleTransitionBusy || !app.pendingBattleStep || !app.story) return;
  const step = app.pendingBattleStep;
  app.pendingBattleStep = null;
  ui.storyBattleStart.hidden = true;
  screenEls.battle.classList.remove("is-story-battle-intro");
  await playBattleTransition(Boolean(step.opponent?.boss));
  startStoryBattle(step.opponent, step.ai || "deck");
}



function showScreen(name) {
  if (!screenEls[name]) return;
  clearToast();
  app.screen = name;
  for (const [key, element] of Object.entries(screenEls)) {
    element.classList.toggle("is-active", key === name);
  }
  document.body.dataset.screen = name;
  document.title = {
    home: "结 · 拍手对战",
    versus: "对战模式 · 结",
    story: "故事模式 · 结",
    guide: "规则与教程 · 结",
    settings: "选项与设置 · 结",
    battle: "对局中 · 结",
    exit: "再会 · 结",
  }[name] || "结 · 拍手对战";
  window.scrollTo({ top: 0, behavior: "auto" });
  if (name !== "battle") {
    closeDock();
    closeDebugPanel();
    fx.reset();
  }
  if (name === "versus") hideResult();
  if (name !== "battle") hideReplay();
}

function toast(message, duration = 2400) {
  clearTimeout(app.toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.add("is-visible");
  app.toastTimer = setTimeout(() => ui.toast.classList.remove("is-visible"), duration);
}

function clearToast() {
  clearTimeout(app.toastTimer);
  ui.toast.classList.remove("is-visible");
}

function openConfirm({ title, text, okText = "确定", cancelText = "继续游戏", danger = false, onOk }) {
  ui.confirmTitle.textContent = title;
  ui.confirmText.textContent = text;
  ui.confirmOk.textContent = okText;
  ui.confirmCancel.textContent = cancelText;
  ui.confirmOk.classList.toggle("is-danger", danger);
  app.confirmAction = onOk;
  ui.confirm.hidden = false;
  requestAnimationFrame(() => ui.confirmCancel.focus({ preventScroll: true }));
}

function closeConfirm() {
  ui.confirm.hidden = true;
  app.confirmAction = null;
}

function handleLockedClick(button) {
  toast(button.dataset.lockedMessage || "该内容暂未开放。");
}
/* ==========================================================================
   Debug 模式
   ========================================================================== */

const DEBUG_FIELDS = [
  { key: "hp", label: "血量", min: 0.5, max: 20, step: 0.5, decimals: 1 },
  { key: "pt", label: "点数", min: 0, max: 40, step: 1, decimals: 0 },
  { key: "tk", label: "免单", min: 0, max: 999999, step: 1, decimals: 0 },
];

function debugValue(player, field) {
  return Math.max(field.min, Math.min(field.max, Number(player[field.key])));
}

function buildDebugControls() {
  if (ui.debugControls.childElementCount > 0) return;
  for (const side of [0, 1]) {
    const group = document.createElement("div");
    group.className = "debug-group";
    const title = document.createElement("div");
    title.className = "debug-group-title";
    title.innerHTML = side === 0
      ? "<span>你 · PLAYER</span><small>LOCAL</small>"
      : "<span>AI · NASH</span><small>REMOTE</small>";
    group.append(title);

    for (const field of DEBUG_FIELDS) {
      const line = document.createElement("div");
      line.className = "debug-line";
      const label = document.createElement("span");
      label.textContent = field.label;
      const minus = document.createElement("button");
      minus.type = "button";
      minus.dataset.side = String(side);
      minus.dataset.stat = field.key;
      minus.dataset.delta = "-1";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `降低${side === 0 ? "你" : "AI"}的${field.label}`);
      const input = document.createElement("input");
      input.type = "number";
      input.className = "debug-input";
      input.id = `debug-${side}-${field.key}`;
      input.dataset.side = String(side);
      input.dataset.stat = field.key;
      input.min = String(field.min);
      input.max = String(field.max);
      input.step = String(field.step);
      input.value = formatDebugValue(field.key === "hp" ? 2 : field.key === "pt" ? 2 : 1, field);
      input.setAttribute("inputmode", field.decimals ? "decimal" : "numeric");
      input.setAttribute("aria-label", `${side === 0 ? "你" : "AI"}的${field.label}`);
      const plus = document.createElement("button");
      plus.type = "button";
      plus.dataset.side = String(side);
      plus.dataset.stat = field.key;
      plus.dataset.delta = "1";
      plus.textContent = "＋";
      plus.setAttribute("aria-label", `提高${side === 0 ? "你" : "AI"}的${field.label}`);
      line.append(label, minus, input, plus);
      group.append(line);
    }
    ui.debugControls.append(group);
  }
}

function formatDebugValue(value, field) {
  return field.decimals ? Number(value).toFixed(field.decimals) : String(Math.round(value));
}

function refreshDebugPanel() {
  if (!app.game || !app.debugEnabled) return;
  buildDebugControls();
  for (const side of [0, 1]) {
    const player = app.game.players[side];
    for (const field of DEBUG_FIELDS) {
      const value = debugValue(player, field);
      const input = $(`debug-${side}-${field.key}`);
      if (input) {
        input.value = formatDebugValue(value, field);
        input.disabled = app.busy || app.game.over;
      }
      const buttons = ui.debugControls.querySelectorAll(
        `button[data-side="${side}"][data-stat="${field.key}"]`,
      );
      for (const button of buttons) {
        const delta = Number(button.dataset.delta);
        const next = value + delta * field.step;
        button.disabled = app.busy || app.game.over || next < field.min || next > field.max;
      }
    }
  }
  ui.debugFill.disabled = app.busy || app.game.over;
  refreshForcedAiSelect();
  if (ui.debugForceSelect) ui.debugForceSelect.disabled = app.busy || app.game.over;
  if (ui.debugForceLock) ui.debugForceLock.disabled = app.busy || app.game.over;
}

function normalizeDebugValue(raw, field) {
  if (!Number.isFinite(raw)) return null;
  const stepped = Math.round(raw / field.step) * field.step;
  return Math.max(field.min, Math.min(field.max, Math.round(stepped * 10) / 10));
}

function applyDebugValue(side, stat, raw) {
  if (!app.debugEnabled || !app.game) return;
  if (app.busy) {
    toast("本回合正在结算，稍后再调整。");
    refreshDebugPanel();
    return;
  }
  if (app.game.over) {
    toast("本局已结束，开始新一局后再调试。");
    refreshDebugPanel();
    return;
  }
  const field = DEBUG_FIELDS.find((item) => item.key === stat);
  const player = app.game.players[side];
  if (!field || !player) return;
  const next = normalizeDebugValue(Number(raw), field);
  if (next === null) {
    refreshDebugPanel();
    return;
  }
  player[stat] = next;
  if (stat === "hp") player.dead = false;
  closeDock();
  renderAll();
  refreshDebugPanel();
  audio.debugTick();
  fx.caption(`DEBUG · ${side === 0 ? "你" : "AI"}的${field.label} → ${formatDebugValue(next, field)}`, 1200);
}

function applyDebugDelta(side, stat, delta) {
  const field = DEBUG_FIELDS.find((item) => item.key === stat);
  if (!field || !app.game) return;
  const player = app.game.players[side];
  if (!player) return;
  const current = debugValue(player, field);
  applyDebugValue(side, stat, current + delta * field.step);
}

function fillDebugStats() {
  if (!app.debugEnabled || !app.game) return;
  if (app.busy) {
    toast("本回合正在结算，稍后再调整。");
    return;
  }
  if (app.game.over) {
    toast("本局已结束，开始新一局后再调试。");
    return;
  }
  for (const player of app.game.players) {
    player.hp = 2;
    player.pt = ptMaxFor(player);
    player.tk = 2;
    player.dead = false;
  }
  closeDock();
  renderAll();
  refreshDebugPanel();
  fx.caption("DEBUG · 双方状态已补满", 1200);
}

function refreshForcedAiSelect() {
  if (!ui.debugForceSelect || !app.game) return;
  const me = app.game.players[1];
  const actions = legalActions(me).filter((action) => canAfford(me, SKILLS[action.sid], action.n));
  const previous = ui.debugForceSelect.value;
  ui.debugForceSelect.replaceChildren();
  if (actions.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "当前没有合法招式";
    ui.debugForceSelect.append(option);
  } else {
    for (const action of actions) {
      const option = document.createElement("option");
      option.value = `${action.sid}:${action.n}`;
      const nText = action.n > 1 ? ` ×${action.n}` : "";
      option.textContent = `${SKILLS[action.sid].name}${nText} · ${costText(SKILLS[action.sid])}`;
      ui.debugForceSelect.append(option);
    }
    if (actions.some((action) => `${action.sid}:${action.n}` === previous)) {
      ui.debugForceSelect.value = previous;
    }
  }
  if (app.forcedAiMove) {
    const sk = SKILLS[app.forcedAiMove.sid];
    ui.debugForceStatus.textContent = `已锁定：${sk?.name || "?"}${app.forcedAiMove.n > 1 ? ` ×${app.forcedAiMove.n}` : ""}`;
  } else {
    ui.debugForceStatus.textContent = "未锁定";
  }
}

function lockForcedAi() {
  if (!app.game || !ui.debugForceSelect?.value) return;
  const [sid, n] = ui.debugForceSelect.value.split(":").map(Number);
  const sk = SKILLS[sid];
  const me = app.game.players[1];
  if (!sk || !canAfford(me, sk, n) || n > maxHits(me, sk)) {
    toast("这招当前资源不足，无法锁定。");
    refreshForcedAiSelect();
    return;
  }
  app.forcedAiMove = { sid, n };
  refreshForcedAiSelect();
  toast(`已锁定 AI 下一手：${sk.name}${n > 1 ? ` ×${n}` : ""}`);
}

function clearForcedAi() {
  app.forcedAiMove = null;
  refreshForcedAiSelect();
  toast("已取消 AI 招式锁定。");
}

function consumeForcedAiAction(game) {
  if (!app.forcedAiMove) return null;
  const move = app.forcedAiMove;
  const me = game.players[1];
  const sk = SKILLS[move.sid];
  app.forcedAiMove = null;
  refreshForcedAiSelect();
  if (!sk || !canAfford(me, sk, move.n) || move.n > maxHits(me, sk)) {
    toast("锁定的招式已不合法，改为正常 AI 出招。");
    return null;
  }
  return { sid: move.sid, n: move.n, probability: 1, source: "debug-forced", tableHit: true };
}

function checkCombatAchievements(playerAction, aiAction, result, isStory) {
  const playerSid = playerAction.sid;
  const playerN = playerAction.n;
  const blockedPlayer = (result.events || []).some((event) => event.type === "blocked" && event.defender === 0);
  if (playerSid === 22 && aiAction.sid === 8 && blockedPlayer) unlockAchievement("scale");
  if (playerSid === 23 && aiAction.sid === 12 && blockedPlayer) unlockAchievement("sinew");
  if (playerSid === 1 && playerN === 3 && aiAction.n === 1) {
    const aiSkill = SKILLS[aiAction.sid];
    if (aiSkill && singleCost(aiSkill) >= 6 && result.winner === "draw") unlockAchievement("three-gun");
  }
  if (!isStory && app.versusMatch && !app.versusMatch.resolved) {
    if (app.game.round === 1 && playerSid === 1 && playerN === 2 && result.winner === 0) {
      app.versusMatch.quickWin = true;
    }
    if (result.over) {
      app.versusMatch.resolved = true;
      const streak = readQuickStreak();
      if (app.versusMatch.quickWin) {
        const next = streak + 1;
        saveQuickStreak(next);
        if (next >= 2) unlockAchievement("quick-draw");
      } else {
        saveQuickStreak(0);
      }
    }
  }
}

function openDebugPanel() {
  if (!app.debugEnabled || !app.game) return;
  buildDebugControls();
  refreshDebugPanel();
  ui.debugConsole.hidden = false;
  app.debugOpen = true;
}

function closeDebugPanel() {
  ui.debugConsole.hidden = true;
  app.debugOpen = false;
}

function toggleDebugPanel() {
  if (app.debugOpen) closeDebugPanel();
  else openDebugPanel();
}

function applyLiveOddsAvailability() {
  app.showLiveOdds = readLiveOddsPreference();
  ui.liveOddsToggle.checked = app.showLiveOdds;
  ui.liveOddsStatus.textContent = app.showLiveOdds ? "当前：显示" : "当前：隐藏";
  ui.oddsRing.hidden = !app.showLiveOdds;
  ui.oddsOffNote.hidden = app.showLiveOdds;
  if (app.game && app.tables) renderOdds();
}

function applySfxAvailability() {
  ui.sfxToggle.checked = audio.enabled;
  ui.sfxStatus.textContent = audio.enabled ? "当前：开启" : "当前：关闭";
}

function applyDifficulty({ persist = false } = {}) {
  app.difficulty = getDifficulty(app.difficulty).key;
  if (persist) saveDifficultyPreference(app.difficulty);
  const mode = getDifficulty(app.difficulty);
  if (ui.difficultyGrid) {
    for (const button of ui.difficultyGrid.querySelectorAll("[data-difficulty]")) {
      const selected = button.dataset.difficulty === mode.key;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }
  if (ui.difficultyNote) {
    ui.difficultyNote.textContent = `${mode.label} · ${mode.desc}`;
  }
  if (ui.battleDifficulty) {
    ui.battleDifficulty.textContent = mode.label;
    ui.battleDifficulty.dataset.difficulty = mode.key;
  }
}

function applyDebugAvailability() {
  ui.debugToggle.checked = app.debugEnabled;
  const locked = !hasDebugAccess();
  ui.debugStatus.textContent = app.debugEnabled
    ? "当前：开启"
    : locked
      ? "当前：关闭 · 需密钥（首次通关后开放）"
      : "当前：关闭";
  ui.debugFab.hidden = !app.debugEnabled;
  if (!app.debugEnabled) closeDebugPanel();
}

function openDebugKey() {
  ui.debugKeyError.textContent = "";
  ui.debugKeyInput.value = "";
  ui.debugKeyOverlay.hidden = false;
  requestAnimationFrame(() => ui.debugKeyInput.focus({ preventScroll: true }));
}

function closeDebugKey() {
  ui.debugKeyOverlay.hidden = true;
  ui.debugKeyInput.value = "";
  ui.debugKeyError.textContent = "";
}

function submitDebugKey() {
  if (ui.debugKeyInput.value.trim() !== DEBUG_SECRET) {
    ui.debugKeyError.textContent = "密钥不正确。";
    ui.debugKeyOverlay.querySelector(".debug-key-card")?.classList.remove("is-shaking");
    void ui.debugKeyOverlay.offsetWidth;
    ui.debugKeyOverlay.querySelector(".debug-key-card")?.classList.add("is-shaking");
    ui.debugKeyInput.select();
    return;
  }
  try {
    localStorage.setItem(DEBUG_UNLOCK_KEY, "1");
  } catch {
    // 当前会话仍然放行。
  }
  closeDebugKey();
  app.debugEnabled = true;
  saveDebugPreference(true);
  unlockAchievement("hacker");
  applyDebugAvailability();
  toast("Debug 模式已开启。");
}


/* ==========================================================================
   策略表加载
   ========================================================================== */

function setLoading(progress, status, note) {
  const value = Math.max(0, Math.min(100, progress));
  ui.loadingBar.style.width = `${value}%`;
  ui.loadingBar.parentElement?.setAttribute("aria-valuenow", String(value));
  if (status) ui.loadingStatus.textContent = status;
  if (note) ui.loadingNote.textContent = note;
}

function resetLoadingDialog() {
  ui.loading.classList.remove("is-error");
  ui.loadingTitle.textContent = "正在唤醒策略核心";
  ui.loadingCancel.hidden = true;
  ui.loadingBar.style.width = "8%";
  ui.loadingBar.parentElement?.setAttribute("aria-valuenow", "8");
}

function showLoadingError(error) {
  audio.ui("error");
  console.error("[结] 策略表加载失败：", error);
  ui.loading.classList.add("is-error");
  ui.loadingTitle.textContent = "策略核心未能启动";
  ui.loadingStatus.textContent = error.message || "未知错误";
  ui.loadingNote.textContent = error.hint || "请确认 game/data/ 中的策略表存在，并通过本地 HTTP 服务打开游戏。";
  ui.loadingCancel.hidden = false;
  ui.loadingBar.style.width = "100%";
  ui.loadingBar.parentElement?.setAttribute("aria-valuenow", "100");
  setTimeout(() => ui.loadingCancel.focus({ preventScroll: true }), 50);
}

async function fetchGzipJson(fileName) {
  let buffer;
  const embedded = window.__JIE_EMBEDDED_TABLES__?.[fileName];
  if (embedded) {
    try {
      const binary = atob(embedded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      buffer = bytes.buffer;
    } catch (error) {
      const wrapped = new Error(`内嵌策略表 ${fileName} 解码失败`);
      wrapped.hint = "单文件版本可能已损坏，请重新获取游戏文件。";
      wrapped.cause = error;
      throw wrapped;
    }
  } else {
    let response;
    try {
      response = await fetch(`data/${fileName}`, { cache: "no-cache" });
    } catch (error) {
      const wrapped = new Error(`读取 ${fileName} 失败。`);
      wrapped.hint = "请检查网络或本地服务是否正常，然后返回重试。";
      wrapped.cause = error;
      throw wrapped;
    }
    if (!response.ok) {
      const error = new Error(`${fileName} 返回 HTTP ${response.status}`);
      error.hint = "文件不存在或路径错误。请保留 game/data/ 目录结构。";
      throw error;
    }
    buffer = await response.arrayBuffer();
  }

  const bytes = new Uint8Array(buffer);
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    const error = new Error(`${fileName} 不是有效的 gzip 文件`);
    error.hint = "文件可能下载不完整，请重新复制原始策略表。";
    throw error;
  }

  if (typeof DecompressionStream === "undefined") {
    const error = new Error("当前浏览器不支持 gzip 解压");
    error.hint = "请使用新版 Chrome / Edge / Firefox / Safari 打开。";
    throw error;
  }

  let text;
  try {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    text = await new Response(stream).text();
  } catch (error) {
    const wrapped = new Error(`${fileName} 解压失败`);
    wrapped.hint = "策略表可能损坏，请重新复制原始文件。";
    wrapped.cause = error;
    throw wrapped;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    const wrapped = new Error(`${fileName} 的 JSON 无法解析`);
    wrapped.hint = "策略表内容异常，请重新复制原始文件。";
    wrapped.cause = error;
    throw wrapped;
  }
}

async function loadTables() {
  const attempt = app.loadAttempt + 1;
  app.loadAttempt = attempt;
  app.loading = true;
  resetLoadingDialog();
  ui.loading.hidden = false;
  audio.loadingStart();
  setLoading(8, "连接博弈状态库……", "首次进入需要解压约 2.4 MB 策略数据");

  try {
    if (location.protocol === "file:" && !window.__JIE_EMBEDDED_TABLES__) {
      const error = new Error("不能直接双击 HTML 打开游戏");
      error.hint = "请在项目目录启动本地 HTTP 服务（例如 python -m http.server 8080），再访问网页。";
      throw error;
    }

    setLoading(18, "下载 1v1 值表与策略矩阵……");
    let settledTables = 0;
    const markTableReady = (table, label) => {
      settledTables += 1;
      if (attempt === app.loadAttempt) {
        setLoading(
          54 + settledTables * 20,
          settledTables === 1 ? `${label}就绪，继续解析另一份策略数据……` : "策略表解析完成，校准纳什概率……",
          `已读取 ${Object.keys(table).length.toLocaleString("zh-CN")} 个博弈状态`,
        );
      }
    };
    const valuePromise = fetchGzipJson("jie_V.json.gz").then((value) => {
      markTableReady(value, "值表");
      return value;
    });
    const policyPromise = fetchGzipJson("jie_pi.json.gz").then((policy) => {
      markTableReady(policy, "策略矩阵");
      return policy;
    });
    const bossPromise = fetchGzipJson("jie_boss_pi.json.gz")
      .then((bossPolicy) => {
        if (bossPolicy) markTableReady(bossPolicy, "Boss 阶段策略");
        return bossPolicy;
      })
      .catch(() => null);
    const storyPromise = fetchGzipJson("jie_story_pi.json.gz")
      .then((storyPolicy) => {
        if (storyPolicy) markTableReady(storyPolicy, "剧情结升级策略");
        return storyPolicy;
      })
      .catch(() => null);

    const [value, policy, bossPolicy, storyPolicy] = await Promise.all([
      valuePromise, policyPromise, bossPromise, storyPromise,
    ]);
    if (attempt !== app.loadAttempt) return false;

    if (!value || !policy || Object.keys(policy).length < 60000) {
      throw new Error("策略表数据不完整");
    }

    app.tables = { value, policy, bossPolicy, storyPolicy };
    setLoading(100, "策略核心已就绪", "63,504 个状态装载完成。准备开局。");
    audio.loadingReady();
    await sleep(300);
    if (attempt !== app.loadAttempt) return false;
    ui.loading.hidden = true;
    app.loading = false;
    return true;
  } catch (error) {
    if (attempt !== app.loadAttempt) return false;
    app.loading = false;
    showLoadingError(error);
    return false;
  }
}

async function enterSinglePlayer() {
  if (app.loading) return;
  if (!app.tables) {
    const ok = await loadTables();
    if (!ok) return;
  }
  startBattle();
  showScreen("battle");
}

/* ==========================================================================
   对局生命周期
   ========================================================================== */

function guideAiActionFor(sid) {
  let target = 9;
  if ([10, 11, 19].includes(sid)) target = 1;        // 反弹 / 小防 / 摩擦 对枪
  if ([15, 16, 13].includes(sid)) target = 3;        // 吸 / 大吸 / 大防 对致命
  if (sid === 21) target = 6;                       // 收 对派波
  if (sid === 22) target = 8;                       // 青龙收 对青龙波
  if (sid === 23) target = 12;                      // 金龙收 对金龙波
  if (sid === 17) target = 15;                      // 拉 对吸
  if (sid === 18) target = 16;                      // 大拉 对大吸
  if (sid === 20) target = 8;                       // 大摩 对青龙波
  return { sid: target, n: 1, probability: 1, source: "guide-demo", tableHit: true };
}

function startBattle({ storyOpponent = null, guideSkill = null } = {}) {
  const isGuide = Boolean(guideSkill);
  app.mode = isGuide ? "guide" : storyOpponent ? "story" : "versus";
  app.game = createGame();
  app.forcedAiMove = null;
  app.guideDemo = isGuide ? { sid: guideSkill, aiAction: guideAiActionFor(guideSkill) } : null;
  app.versusMatch = storyOpponent || isGuide ? null : { quickWin: false, resolved: false };
  if (storyOpponent) {
    const progress = normalizeStoryProgress(app.storyProgress);
    const [player, ai] = app.game.players;
    const entry = app.story?.entryBonuses || storyEntryState(app.story?.chapter?.id).bonuses;
    player.hp = Math.min(20, 2 + (entry.hp || 0));
    player.opGain = entry.opGain || 0;
    player.pt = 2 + (entry.pt || 0);
    player.tk = 1 + (entry.tk || 0);
    player.maxHp = player.hp;
    ai.hp = Number(storyOpponent.hp) || 2;
    ai.pt = Number(storyOpponent.pt) || 2;
    ai.tk = Number(storyOpponent.tk) || 1;
    ai.opGain = 0;
    ai.maxHp = ai.hp;
    app.storyBattle = storyOpponent;
    if (app.story) {
      applyOpponentColor(storyOpponent);
      app.story.playerSkills = storyEntryState(app.story.chapter.id).skills;
      if (storyOpponent.boss) {
        ai.hp = 2;
        ai.maxHp = 2;
        ai.opGain = 0;
        app.story.boss = { lives: 12, total: 12, phase: 1 };
        ui.bossBackdrop.hidden = false;
        screenEls.battle.classList.add("has-boss-backdrop");
      } else {
        app.story.boss = null;
        ui.bossBackdrop.hidden = true;
        screenEls.battle.classList.remove("has-boss-backdrop");
        // 非 Boss 剧情对手同步玩家的「结」收益升级；血量、免单不变。
        ai.opGain = player.opGain || 0;
      }
      updateBossLives();
    }
    screenEls.battle.classList.add("is-story");
    screenEls.battle.classList.remove("is-story-dialogue");
    if (app.story) setStoryScene(app.story.scene || app.story.chapter.scene);
    ui.battleTitle.textContent = app.story?.chapter?.title || "故事模式";
    ui.battleModeText.textContent = `STORY · ${app.story?.chapter?.order || "章节"}`;
    ui.aiName.textContent = storyOpponent.name;
    ui.aiSide.textContent = storyOpponent.tag || "STORY";
    ui.aiOrbName.textContent = storyOpponent.name.slice(0, 1);
    ui.aiOrbSub.textContent = storyOpponent.tag || "STORY";
    ui.aiStatus.textContent = "剧情对手";
    ui.battleRestart.textContent = "重开本场";
    ui.battleExit.textContent = "退出章节";
  } else {
    app.storyBattle = null;
    applyOpponentColor(null);
    if (ui.bossLives) ui.bossLives.hidden = true;
    if (ui.bossBackdrop) ui.bossBackdrop.hidden = true;
    screenEls.battle.classList.remove("is-story", "is-story-dialogue", "is-story-battle-intro", "has-boss-backdrop");
    screenEls.battle.dataset.storyScene = "";
    ui.battleTitle.textContent = isGuide ? "招式演示" : "单人演武";
    ui.battleModeText.textContent = isGuide ? "TUTORIAL · SKILL DEMO" : "1 V 1 · NASH PROTOCOL";
    ui.aiName.textContent = isGuide ? "演练对手" : "AI 对手";
    ui.aiSide.textContent = isGuide ? "TRAINING" : "NASH ENGINE";
    ui.aiOrbName.textContent = isGuide ? "演" : "AI";
    ui.aiOrbSub.textContent = isGuide ? "DEMO" : "NASH";
    ui.battleRestart.textContent = isGuide ? "重新演示" : "重新开始";
    ui.battleExit.textContent = isGuide ? "返回教程" : "退出对战";
    if (isGuide) {
      const [player, ai] = app.game.players;
      player.hp = 20;
      player.maxHp = 20;
      player.pt = 20;
      player.tk = 2;
      player.opGain = 0;
      ai.hp = 20;
      ai.maxHp = 20;
      ai.pt = 20;
      ai.tk = 2;
      ai.opGain = 0;
    }
  }
  app.busy = false;
  app.selected = null;
  app.pendingN = 1;
  app.replay = storyOpponent || isGuide ? null : {
    difficulty: app.difficulty,
    initial: snapshotPlayers(app.game.players),
    initialWinRate: playerWinRateFromSnapshot(app.game.players, false, null, app.difficulty),
    rounds: [],
    result: null,
  };
  closeDock();
  closeConfirm();
  closeDebugPanel();
  hideResult();
  hideReplay();
  hideClap();
  fx.reset();
  applyDebugAvailability();
  applyDifficulty();
  ui.log.innerHTML = "";
  ui.logCount.textContent = "0 回合";
  ui.phase.textContent = "等待出招";
  ui.aiStatus.textContent = isGuide ? "配合演示" : storyOpponent ? "剧情对手" : "已就绪";
  setHint(isGuide ? `演示模式：点击【${SKILLS[guideSkill].name}】出招。` : DEFAULT_HINT);
  renderAll();
  renderInitialLog();
}

function snapshotPlayers(players) {
  return players.map((player) => ({
    hp: player.hp,
    pt: player.pt,
    tk: player.tk,
  }));
}

function playerWinRateFromSnapshot(players, over = false, winner = null, difficultyKey = app.difficulty) {
  if (over) {
    if (winner === 0) return 1;
    if (winner === 1) return 0;
    return 0.5;
  }
  if (!app.tables?.value) return 0.5;
  const ratio = getDifficulty(difficultyKey).ratio;
  const probe = {
    players: players.map((player) => ({
      hp: player.hp,
      pt: player.pt,
      tk: player.tk,
    })),
  };
  try {
    const aiRate = theoreticalAiWinRate(probe, app.tables.value) * ratio;
    return Math.max(0, Math.min(1, 1 - aiRate));
  } catch {
    return 0.5;
  }
}

function recordReplayRound(result, playerAction, aiAction) {
  if (!app.replay) return;
  const before = snapshotPlayers(result.before);
  const after = snapshotPlayers(result.after);
  const round = {
    round: result.round,
    playerAction: { sid: playerAction.sid, n: playerAction.n },
    aiAction: {
      sid: aiAction.sid,
      n: aiAction.n,
      probability: aiAction.probability,
    },
    before,
    after,
    damage: [...result.damage],
    events: result.events.map((event) => ({ ...event })),
    winRateBefore: playerWinRateFromSnapshot(before, false, null, app.replay.difficulty),
    winRateAfter: playerWinRateFromSnapshot(after, result.over, result.winner, app.replay.difficulty),
    over: result.over,
    winner: result.winner,
  };
  app.replay.rounds.push(round);
  if (result.over) {
    app.replay.result = {
      over: true,
      winner: result.winner,
      round: result.round,
    };
  }
}

function restartBattle() {
  if (!app.game || app.busy) {
    if (app.busy) toast("本回合正在结算，请稍候。");
    return;
  }
  if (app.mode === "guide" && app.guideDemo) {
    startGuideDemo(app.guideDemo.sid);
    return;
  }
  if (app.mode === "story") {
    if (!app.storyBattle) return;
    openConfirm({
      title: "重开本场？",
      text: "本场生命、点数与战况会回到开始时。章节进度不会改变。",
      okText: "重开本场",
      onOk: () => startStoryBattle(app.storyBattle),
    });
    return;
  }
  if (app.game.over) {
    startBattle();
    return;
  }
  openConfirm({
    title: "重新开始这一局？",
    text: "当前生命、点数与战况都会清空，回到双方最初的二点生命。",
    okText: "重新开始",
    onOk: startBattle,
  });
}

function leaveBattle() {
  if (app.busy) {
    toast("本回合正在结算，请稍候。");
    return;
  }
  if (app.mode === "guide") {
    openConfirm({
      title: "返回规则与教程？",
      text: "本次招式演示不会保留，也不会影响成就或对战记录。",
      okText: "返回教程",
      onOk: () => {
        app.game = null;
        app.guideDemo = null;
        app.busy = false;
        hideResult();
        closeDock();
        showScreen("guide");
      },
    });
    return;
  }
  if (app.mode === "story") {
    requestExitStoryChapter();
    return;
  }
  openConfirm({
    title: "离开这张桌子？",
    text: "本局进度不会保留。你可以回到对战选择，或继续留在道场。",
    okText: "离开对战",
    danger: true,
    onOk: () => {
      app.game = null;
      app.busy = false;
      hideResult();
      closeDock();
      showScreen("versus");
    },
  });
}

function requestExitGame() {
  openConfirm({
    title: "要退出游戏吗？",
    text: "道场会留在这里。浏览器可能不允许网页自行关闭标签页，届时直接关闭本页即可。",
    okText: "退出游戏",
    danger: true,
    onOk: () => {
      showScreen("exit");
      setTimeout(() => {
        try {
          window.close();
        } catch {
          // 浏览器阻止关闭时停留在告别页。
        }
      }, 500);
    },
  });
}

/* ==========================================================================
   渲染
   ========================================================================== */

function renderAll() {
  if (!app.game) return;
  renderRound();
  renderStats();
  renderSkills();
  renderOdds();
  refreshDebugPanel();
}

function renderRound() {
  if (!app.game) return;
  const displayRound = app.game.over ? app.game.round : app.game.round + 1;
  ui.roundBadge.textContent = pad2(displayRound);
  ui.roundCenter.textContent = String(displayRound);
}

function renderStats() {
  if (!app.game) return;
  const [player, ai] = app.game.players;
  paintStats(0, player);
  paintStats(1, ai);
}

function paintStats(side, player) {
  const isPlayer = side === 0;
  const hud = isPlayer ? ui.playerHud : ui.aiHud;
  const hpEl = isPlayer ? ui.playerHp : ui.aiHp;
  const barEl = isPlayer ? ui.playerHpBar : ui.aiHpBar;
  const ptEl = isPlayer ? ui.playerPt : ui.aiPt;
  const tkEl = isPlayer ? ui.playerTk : ui.aiTk;

  const safeHp = Math.max(0, player.hp);
  hpEl.textContent = hpText(safeHp);
  const maxHp = Math.max(1, player.maxHp || safeHp || 1);
  barEl.style.width = `${Math.max(0, Math.min(100, (safeHp / maxHp) * 100))}%`;
  barEl.classList.toggle("is-low", safeHp <= 1 && safeHp > 0.5);
  barEl.classList.toggle("is-critical", safeHp <= 0.5);

  ptEl.textContent = String(player.pt);
  tkEl.textContent = String(player.tk);

  hud.classList.toggle("is-low", safeHp <= 1);
  hud.classList.toggle("is-critical", safeHp <= 0.5);
  hud.classList.toggle("is-dead", player.dead || safeHp <= 0);
}

function renderOdds() {
  if (!app.game) return;
  if (app.mode === "story" || app.mode === "guide") {
    ui.oddsRing.hidden = true;
    ui.oddsOffNote.hidden = true;
    return;
  }
  if (!app.tables) return;
  const enabled = app.showLiveOdds;
  ui.oddsRing.hidden = !enabled;
  ui.oddsOffNote.hidden = enabled;
  if (!enabled) return;
  const ratio = getDifficulty(app.difficulty).ratio;
  const rate = Math.max(0, Math.min(1, theoreticalAiWinRate(app.game, app.tables.value) * ratio));
  const percentage = rate * 100;
  ui.aiOdds.textContent = `${percentage.toFixed(1)}%`;
  ui.oddsRing.style.setProperty("--odds", percentage.toFixed(1));
}

function skillUnavailableReason(sk, player) {
  if (app.game?.over) return "对局已结束";
  if (app.busy) return "本回合结算中";
  if (sk.cost > 0 && player.pt < sk.cost) return "点数不足";
  if (sk.ticket && player.tk < sk.ticket) return "免单不足";
  return "当前不可用";
}

function renderSkills() {
  if (!app.game) return;
  const player = app.game.players[0];
  const canAct = !app.busy && !app.game.over;
  const ids = app.mode === "story" && app.story?.playerSkills?.length
    ? SKILL_ORDER.filter((sid) => app.story.playerSkills.includes(sid))
    : SKILL_ORDER;
  ui.skillGrid.innerHTML = "";
  if (ui.skillsCount) ui.skillsCount.textContent = `${ids.length} 式`;

  for (const sid of ids) {
    const sk = SKILLS[sid];
    const max = maxHits(player, sk);
    const demoLocked = app.mode === "guide" && app.guideDemo && app.guideDemo.sid !== sid;
    const disabled = !canAct || max < 1 || demoLocked;
    const tile = createSkillTile(sk, {
      disabled,
      reason: demoLocked ? "演示模式只展示当前招式" : skillUnavailableReason(sk, player),
      n: max,
    });
    if (app.selected?.sid === sk.id && !disabled) tile.classList.add("is-selected");
    if (app.mode === "guide" && app.guideDemo?.sid === sk.id && !disabled) {
      tile.classList.add("is-selected");
    }
    if (sk.multi && max > 1) {
      const badge = document.createElement("span");
      badge.className = "skill-badge";
      badge.textContent = `×${max}`;
      tile.append(badge);
    }
    if (sk.cost < 0 && (player.opGain || 0) > 0) {
      const cost = tile.querySelector(".skill-cost");
      if (cost) cost.textContent = `+${1 + player.opGain} 点`;
    }
    ui.skillGrid.append(tile);
  }

  if (app.busy) setHint("拍手 · 出招。双方招式即将揭晓……");
  else if (app.game.over) setHint("对局结束。可以再来一局，或返回对战选择。");
  else if (app.mode === "guide" && app.guideDemo) {
    setHint(`演示模式：点击【${SKILLS[app.guideDemo.sid].name}】出招。其他招式暂不可用。`);
  }
}

function setHint(text, active = false) {
  ui.skillHint.textContent = text;
  ui.skillHint.classList.toggle("is-active", active);
}

function resetHint() {
  if (!app.game) return;
  if (app.busy) setHint("拍手 · 出招。双方招式即将揭晓……");
  else if (app.game.over) setHint("对局结束。可以再来一局，或返回对战选择。");
  else if (app.mode === "guide" && app.guideDemo) {
    setHint(`演示模式：点击【${SKILLS[app.guideDemo.sid].name}】出招。`);
  } else setHint(DEFAULT_HINT);
}

function renderInitialLog() {
  const empty = document.createElement("div");
  empty.className = "log-empty";
  if (app.mode === "guide") {
    const sk = SKILLS[app.guideDemo?.sid];
    empty.innerHTML = `
      <span class="log-empty-mark">结</span>
      <p>招式演示 · ${sk?.name || ""}。<br>对手会配合这一式，点击招式出招。</p>
      <small>演示不会计入成就或对战记录。</small>
    `;
  } else if (app.mode === "story" && app.storyBattle) {
    empty.innerHTML = `
      <span class="log-empty-mark">结</span>
      <p>你与${app.storyBattle.name}对坐。<br>${app.story?.chapter?.title || "旧区"}的风从桌边穿过。</p>
      <small>选择招式，开始第 1 回合。</small>
    `;
  } else {
    empty.innerHTML = `
      <span class="log-empty-mark">结</span>
      <p>你与纳什核心对坐。<br>两掌之后，先落子的人未必赢。</p>
      <small>选择招式，开始第 1 回合。</small>
    `;
  }
  ui.log.append(empty);
}

/* ==========================================================================
   玩家出招与回合结算
   ========================================================================== */

function handleSkillClick(sid) {
  if (!app.game || app.busy || app.game.over) return;
  const player = app.game.players[0];
  const sk = SKILLS[sid];
  if (!sk) return;
  const max = maxHits(player, sk);
  if (max < 1) return;
  audio.ui("select");

  if (sk.multi && max > 1) {
    openDock(sk, max);
    return;
  }
  closeDock();
  void commitAction(sk.id, 1);
}

function openDock(sk, max) {
  app.selected = { sid: sk.id, max };
  app.pendingN = 1;
  ui.actionDock.hidden = false;
  document.body.classList.add("has-action-dock");
  ui.dockSkill.textContent = sk.name;
  updateDock();
  renderSkills();
  requestAnimationFrame(() => ui.dockConfirm.focus({ preventScroll: true }));
}

function closeDock() {
  app.selected = null;
  app.pendingN = 1;
  ui.actionDock.hidden = true;
  document.body.classList.remove("has-action-dock");
}

function updateDock() {
  if (!app.selected) return;
  const sk = SKILLS[app.selected.sid];
  const n = app.pendingN;
  const max = app.selected.max;
  const totalCost = sk.ticket ? `${n * sk.ticket} 免单` : `${n * (sk.cost || 0)} 点`;
  const damage = sk.dmg ? ` · ${formatNum(sk.dmg * n)} 伤害` : "";
  ui.dockDetail.textContent = `每发 ${costText(sk)} · 共 ${totalCost}${damage}`;
  ui.hitCount.textContent = String(n);
  ui.hitMinus.disabled = n <= 1;
  ui.hitPlus.disabled = n >= max;
  ui.dockConfirm.textContent = n > 1 ? `出招 ×${n}` : "出招";
}

function adjustHits(delta) {
  if (!app.selected) return;
  const next = Math.max(1, Math.min(app.selected.max, app.pendingN + delta));
  if (next === app.pendingN) return;
  app.pendingN = next;
  updateDock();
}

function showClap(round) {
  ui.clapRound.textContent = String(round);
  ui.clapLayer.classList.remove("is-active");
  void ui.clapLayer.offsetWidth;
  ui.clapLayer.classList.add("is-active");
  audio.clap();
}

function playStoryClapOnce() {
  if (!app.story || app.story.clapPlayed) return;
  app.story.clapPlayed = true;
  ui.clapLayer.classList.add("is-story-intro");
  ui.clapLayer.classList.remove("is-active");
  void ui.clapLayer.offsetWidth;
  ui.clapLayer.classList.add("is-active");
  audio.storyStart();
  window.setTimeout(() => ui.clapLayer.classList.remove("is-story-intro"), 1500);
}

function hideClap() {
  ui.clapLayer.classList.remove("is-active", "is-story-intro");
}

function floatDamage(side, amount) {
  if (!(amount > 0)) return;
  const hud = side === 0 ? ui.playerHud : ui.aiHud;
  const float = document.createElement("span");
  float.className = "damage-float";
  float.textContent = `-${formatNum(amount)}`;
  hud.append(float);
  setTimeout(() => float.remove(), 1100);
}

async function commitAction(sid, n) {
  if (!app.game || app.busy || app.game.over) return;
  if (app.mode === "guide" && app.guideDemo && app.guideDemo.sid !== sid) return;
  const player = app.game.players[0];
  const sk = SKILLS[sid];
  if (!sk || !canAfford(player, sk, n)) {
    toast("当前资源不足，无法出这一招。");
    return;
  }

  closeDock();
  closeDebugPanel();
  app.busy = true;
  app.selected = null;
  ui.phase.textContent = "拍手 · 出招";
  ui.aiStatus.textContent = "推演中…";
  renderSkills();
  refreshDebugPanel();
  showClap(app.game.round + 1);

  await sleep(480);
  hideClap();

  let aiAction;
  let result;
  const isStory = app.mode === "story";
  const isGuide = app.mode === "guide";
  try {
    if (!isStory && !isGuide && !app.tables?.policy) throw new Error("策略表尚未装载");
    const forcedAiAction = isGuide ? null : consumeForcedAiAction(app.game);
    aiAction = forcedAiAction || (isGuide
      ? app.guideDemo.aiAction
      : isStory
        ? chooseStoryAction(app.storyBattle, app.game)
        : chooseAiAction(app.game, app.tables.policy, Math.random, app.difficulty));
    result = runRound(
      app.game,
      { sid, n },
      { sid: aiAction.sid, n: aiAction.n },
    );
    if (!isGuide) checkCombatAchievements({ sid, n }, aiAction, result, isStory);
    if (!isStory && !isGuide) recordReplayRound(result, { sid, n }, aiAction);
  } catch (error) {
    console.error("[结] 回合结算失败：", error);
    app.busy = false;
    ui.phase.textContent = "等待出招";
    ui.aiStatus.textContent = "已就绪";
    renderAll();
    toast("这一回合结算失败，请重新出招。");
    return;
  }

  ui.phase.textContent = "交手";
  audio.playRound({ playerAction: { sid, n }, aiAction, result });
  let fxInfo = { heldWhiteout: false };
  try {
    fxInfo = await fx.playRound({
      playerAction: { sid, n },
      aiAction,
      result,
      playerOpGain: app.game?.players?.[0]?.opGain || 0,
      aiOpGain: app.game?.players?.[1]?.opGain || 0,
    }) || fxInfo;
  } catch (error) {
    console.error("[结] 动画播放失败，继续结算：", error);
    fx.clearEffects();
  }

  if (Array.isArray(result.damage)) {
    if (result.damage[0] > 0) audio.playHurt(0, result.damage[0]);
    if (result.damage[1] > 0) audio.playHurt(1, result.damage[1]);
  }
  const guardIds = new Set([11, 13]);
  if (guardIds.has(aiAction.sid) && result.damage[1] > 0) audio.guardBreak(1);
  if (guardIds.has(sid)) {
    const blocked = (result.events || []).some((event) => event.type === "blocked" && event.defender === 0);
    if (blocked) audio.guardSuccess(0);
  }

  renderAll();
  floatDamage(0, result.damage[0]);
  floatDamage(1, result.damage[1]);
  appendLog(result, { sid, n }, aiAction);

  ui.aiStatus.textContent = result.over ? "对局结束" : "已就绪";
  ui.phase.textContent = result.over ? "对局结束" : "等待出招";

  if (result.over) {
    renderSkills();
    refreshDebugPanel();
    app.busy = false;
    if (isStory) {
      if (fxInfo.heldWhiteout) await fx.releaseWhiteout(900);
      await sleep(420);
      await handleStoryBattleEnd(result);
      return;
    }
    if (fxInfo.heldWhiteout) {
      ui.result.style.pointerEvents = "none";
      showResult(result);
      await fx.releaseWhiteout(1100);
      ui.result.style.pointerEvents = "";
      app.busy = false;
      renderSkills();
      refreshDebugPanel();
      return;
    }
    await sleep(460);
    app.busy = false;
    renderSkills();
    refreshDebugPanel();
    showResult(result);
    return;
  }

  app.busy = false;
  renderSkills();
  renderRound();
  resetHint();
  refreshDebugPanel();

  if (fxInfo.heldWhiteout) {
    await fx.releaseWhiteout(700);
  }
}

/* ==========================================================================
   战况记录
   ========================================================================== */

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function actionName(action) {
  const sk = SKILLS[action.sid];
  if (!sk) return "未知";
  return action.n > 1 ? `${sk.name} ×${action.n}` : sk.name;
}

function appendLog(result, playerAction, aiAction) {
  ui.log.querySelector(".log-empty")?.remove();

  const entry = makeElement("article", "log-entry");
  const head = makeElement("div", "log-entry-head");
  head.append(
    makeElement("span", "log-round", `ROUND ${pad2(result.round)}`),
    makeElement("span", "log-outcome", result.over ? "终局" : "结算"),
  );
  entry.append(head);

  const actions = makeElement("div", "log-actions");
  actions.append(
    buildLogAction("你", playerAction, "player"),
    buildLogAction("AI", aiAction, "ai", aiAction),
  );
  entry.append(actions);

  const summary = makeElement("div", "log-summary");
  if (result.damage[0] > 0) summary.append(makeElement("span", "log-damage", `你 -${formatNum(result.damage[0])} HP`));
  if (result.damage[1] > 0) summary.append(makeElement("span", "log-damage", `AI -${formatNum(result.damage[1])} HP`));

  const notes = describeEvents(result.events);
  if (notes.length === 0 && result.damage[0] === 0 && result.damage[1] === 0) {
    summary.append(makeElement("span", "log-neutral", "双方试探，无人受伤。"));
  }
  for (const note of notes) summary.append(makeElement("span", "log-note", note));
  entry.append(summary);

  ui.log.append(entry);
  while (ui.log.querySelectorAll(".log-entry").length > 16) {
    ui.log.querySelector(".log-entry")?.remove();
  }
  ui.log.scrollTop = ui.log.scrollHeight;
  ui.logCount.textContent = `${result.round} 回合`;
}

function buildLogAction(label, action, side, aiAction) {
  const row = makeElement("div", `log-action ${side}`);
  const who = makeElement("span", "log-side", label);
  const move = makeElement("span", "log-move", actionName(action));
  row.append(who, move);
  if (side === "ai" && aiAction) {
    if (aiAction.tableHit) {
      row.append(makeElement("span", "log-prob", `策略 ${(aiAction.probability * 100).toFixed(1)}%`));
    } else {
      row.append(makeElement("span", "log-prob is-fallback", "兜底出招"));
    }
  }
  const sk = SKILLS[action.sid];
  if (sk) {
    let cost = costText(sk);
    if (sk.id === 9 && app.mode === "story") {
      const sideIndex = side === "player" ? 0 : 1;
      const gain = app.game?.players?.[sideIndex]?.opGain || 0;
      cost = `+${1 + gain} 点`;
    }
    row.append(makeElement("span", "log-cost", cost));
  }
  return row;
}

function describeEvents(events) {
  const notes = [];
  const names = ["你", "AI"];
  for (const event of events) {
    if (event.type === "blocked") {
      const side = event.defender === 0 ? "你" : "AI";
      notes.push(`${side} 挡下了这一击`);
    } else if (event.type === "rebound") {
      notes.push(`${names[event.target]} 被反弹 -${formatNum(event.amount)} HP`);
    } else if (event.type === "drain") {
      const parts = [];
      if (event.points) parts.push(`+${event.points} 点`);
      if (event.tickets) parts.push(`+${event.tickets} 免单`);
      notes.push(`${names[event.actor]} 吸得 ${parts.join(" / ")}`);
    } else if (event.type === "pull") {
      notes.push(`${names[event.target]} 被拉 -${event.amount} HP`);
    } else if (event.type === "friction") {
      notes.push(`${names[event.target]} 摩擦反噬 -${formatNum(event.amount)} HP`);
    }
  }
  return [...new Set(notes)];
}

/* ==========================================================================
   结果与确认
   ========================================================================== */

function showResult(result) {
  closeDebugPanel();
  const [player] = app.game.players;
  const winner = result.winner;
  const isWin = winner === 0;
  const isDraw = winner === "draw";

  ui.resultCard.dataset.result = isDraw ? "draw" : isWin ? "win" : "lose";
  ui.resultSeal.textContent = isDraw ? "和" : isWin ? "胜" : "负";
  ui.resultTitle.textContent = isDraw ? "同归于尽。" : isWin ? "你赢了。" : "你输了。";
  ui.resultSub.textContent = isDraw
    ? "最后一掌同时落下，谁也没能站着离开。"
    : isWin
      ? "你击穿了纳什核心的预测。这一局，读心的人是你。"
      : "策略核心先一步看穿了你。再拍一次，换一种节奏。";
  ui.resultRounds.textContent = String(result.round);
  ui.resultHp.textContent = hpText(player.hp);
  ui.resultActions.textContent = String(result.round);
  ui.resultReplay.disabled = !app.replay || app.replay.rounds.length === 0;
  ui.result.hidden = false;
  audio.result(winner);
  setTimeout(() => $("result-again").focus({ preventScroll: true }), 80);
}

function hideResult() {
  ui.result.hidden = true;
  ui.result.style.pointerEvents = "";
}

/* ==========================================================================
    对局复盘
    ========================================================================== */

function hideReplay() {
  if (ui.replay) ui.replay.hidden = true;
}

function openReplay() {
  if (!app.replay || app.replay.rounds.length === 0) {
    toast("这一局还没有可复盘的数据。");
    return;
  }
  app.replayIndex = 0;
  ui.result.hidden = true;
  ui.replay.hidden = false;
  renderReplay();
  setTimeout(() => ui.replayClose.focus({ preventScroll: true }), 80);
}

function closeReplay() {
  hideReplay();
  ui.result.hidden = false;
  setTimeout(() => ui.resultReplay.focus({ preventScroll: true }), 80);
}

function setReplayIndex(index) {
  if (!app.replay) return;
  const total = app.replay.rounds.length;
  const next = Math.max(0, Math.min(total - 1, index));
  if (next === app.replayIndex) return;
  app.replayIndex = next;
  audio.replayStep();
  renderReplay();
}

function replayDelta(before, after, digits = 1) {
  const diff = Number((Number(after) - Number(before)).toFixed(2));
  if (Math.abs(diff) < 0.0001) return "±0";
  const text = digits > 0 ? diff.toFixed(digits) : String(Math.round(diff));
  return diff > 0 ? `+${text}` : text;
}

function makeReplayStat(label, before, after, suffix = "", digits = 1) {
  const row = makeElement("div", "replay-stat");
  const flow = makeElement("div", "replay-stat-flow");
  flow.append(
    makeElement("span", "replay-stat-before", `${before}${suffix}`),
    makeElement("i", "replay-stat-arrow", "→"),
    makeElement("span", "replay-stat-after", `${after}${suffix}`),
  );
  const delta = replayDelta(before, after, digits);
  const deltaEl = makeElement("em", "replay-stat-delta", delta);
  if (delta.startsWith("-")) deltaEl.classList.add("is-down");
  if (delta.startsWith("+")) deltaEl.classList.add("is-up");
  row.append(makeElement("span", "replay-stat-label", label), flow, deltaEl);
  return row;
}

function buildReplaySide(side, round) {
  const before = round.before[side];
  const after = round.after[side];
  const card = makeElement("article", `replay-side ${side === 0 ? "player" : "ai"}`);
  const head = makeElement("header", "replay-side-head");
  head.append(
    makeElement("span", "replay-side-tag", side === 0 ? "PLAYER" : "NASH"),
    makeElement("b", "", side === 0 ? "你" : "AI"),
  );
  card.append(head);
  card.append(
    makeReplayStat("血量", hpText(before.hp), hpText(after.hp)),
    makeReplayStat("点数", before.pt, after.pt, " 点", 0),
    makeReplayStat("免单", before.tk, after.tk, " 张", 0),
  );
  return card;
}

function renderReplay() {
  if (!app.replay) return;
  const rounds = app.replay.rounds;
  if (rounds.length === 0) return;
  const index = Math.max(0, Math.min(rounds.length - 1, app.replayIndex));
  app.replayIndex = index;
  const round = rounds[index];
  const mode = getDifficulty(app.replay.difficulty || app.difficulty);
  ui.replaySub.textContent = `${mode.label}难度 · 逐回合检查双方的出招与资源变化。`;

  ui.replayIndex.textContent = String(index + 1);
  ui.replayTotal.textContent = String(rounds.length);
  ui.replayPrev.disabled = index === 0;
  ui.replayNext.disabled = index === rounds.length - 1;

  ui.replayTimeline.innerHTML = "";
  rounds.forEach((item, roundIndex) => {
    const button = makeElement("button", "replay-timeline-btn", `R${pad2(item.round)}`);
    button.type = "button";
    button.dataset.index = String(roundIndex);
    button.title = `第 ${item.round} 回合`;
    button.classList.toggle("is-active", roundIndex === index);
    button.setAttribute("aria-label", `查看第 ${item.round} 回合`);
    button.addEventListener("click", () => setReplayIndex(roundIndex));
    ui.replayTimeline.append(button);
  });

  const playerAction = actionName(round.playerAction);
  const aiAction = actionName(round.aiAction);
  ui.replayActions.innerHTML = "";
  const playerCard = makeElement("div", "replay-action-card player");
  playerCard.append(
    makeElement("span", "replay-action-who", "你"),
    makeElement("b", "", playerAction),
    makeElement("small", "", `点数 ${replayDelta(round.before[0].pt, round.after[0].pt, 0)} · 免单 ${replayDelta(round.before[0].tk, round.after[0].tk, 0)}`),
  );
  const aiCard = makeElement("div", "replay-action-card ai");
  aiCard.append(
    makeElement("span", "replay-action-who", "AI"),
    makeElement("b", "", aiAction),
    makeElement("small", "", Number.isFinite(round.aiAction.probability)
      ? `策略 ${(round.aiAction.probability * 100).toFixed(1)}% · 点数 ${replayDelta(round.before[1].pt, round.after[1].pt, 0)}`
      : `点数 ${replayDelta(round.before[1].pt, round.after[1].pt, 0)}`),
  );
  ui.replayActions.append(playerCard, aiCard);

  ui.replayStats.innerHTML = "";
  ui.replayStats.append(buildReplaySide(0, round), buildReplaySide(1, round));

  const notes = describeEvents(round.events);
  const outcome = [];
  if (round.over) {
    outcome.push(round.winner === 0 ? "终局 · 你获胜" : round.winner === 1 ? "终局 · AI 获胜" : "终局 · 平局");
  }
  outcome.push(`本回合伤害：你 ${formatNum(round.damage[0])} · AI ${formatNum(round.damage[1])}`);
  if (notes.length) outcome.push(notes.join(" ／ "));
  ui.replayOutcome.textContent = outcome.join("　|　");

  renderReplayChart(index);
}

function renderReplayChart(activeIndex) {
  const rounds = app.replay?.rounds || [];
  ui.replayChart.innerHTML = "";
  const points = [
    { label: "开局", rate: app.replay?.initialWinRate ?? 0.5, initial: true },
    ...rounds.map((round, index) => ({
      label: String(index + 1),
      rate: round.winRateAfter,
    })),
  ];
  if (points.length === 0) return;

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 620 220");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "你的理论胜率走势");
  ui.replayChart.append(svg);

  const pad = { left: 42, right: 18, top: 16, bottom: 30 };
  const width = 620 - pad.left - pad.right;
  const height = 220 - pad.top - pad.bottom;
  const xAt = (index) => pad.left + (points.length === 1 ? width / 2 : (width * index) / (points.length - 1));
  const yAt = (rate) => pad.top + height * (1 - Math.max(0, Math.min(1, rate)));

  const defs = document.createElementNS(NS, "defs");
  const gradient = document.createElementNS(NS, "linearGradient");
  gradient.setAttribute("id", "replay-win-gradient");
  gradient.setAttribute("x1", "0");
  gradient.setAttribute("y1", "0");
  gradient.setAttribute("x2", "0");
  gradient.setAttribute("y2", "1");
  const stopTop = document.createElementNS(NS, "stop");
  stopTop.setAttribute("offset", "0");
  stopTop.setAttribute("stop-color", "#e6bc78");
  stopTop.setAttribute("stop-opacity", "0.22");
  const stopBottom = document.createElementNS(NS, "stop");
  stopBottom.setAttribute("offset", "1");
  stopBottom.setAttribute("stop-color", "#e6bc78");
  stopBottom.setAttribute("stop-opacity", "0");
  gradient.append(stopTop, stopBottom);
  defs.append(gradient);
  svg.append(defs);

  for (const rate of [1, 0.75, 0.5, 0.25, 0]) {
    const y = yAt(rate);
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", String(pad.left));
    line.setAttribute("x2", String(620 - pad.right));
    line.setAttribute("y1", String(y));
    line.setAttribute("y2", String(y));
    line.setAttribute("stroke", rate === 0.5 ? "rgba(230,188,120,.22)" : "rgba(255,255,255,.075)");
    line.setAttribute("stroke-dasharray", rate === 0.5 ? "4 6" : "0");
    svg.append(line);
    const label = document.createElementNS(NS, "text");
    label.setAttribute("x", String(pad.left - 10));
    label.setAttribute("y", String(y + 3));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("fill", "rgba(184,183,175,.55)");
    label.setAttribute("font-size", "9");
    label.textContent = `${Math.round(rate * 100)}%`;
    svg.append(label);
  }

  const linePoints = points.map((point, index) => `${xAt(index)},${yAt(point.rate)}`).join(" ");
  const areaPath = document.createElementNS(NS, "path");
  areaPath.setAttribute("d", `M ${pad.left},${pad.top + height} L ${xAt(0)},${yAt(points[0].rate)} ${points.slice(1).map((point, index) => `L ${xAt(index + 1)},${yAt(point.rate)}`).join(" ")} L ${xAt(points.length - 1)},${pad.top + height} Z`);
  areaPath.setAttribute("fill", "url(#replay-win-gradient)");
  svg.append(areaPath);

  const polyline = document.createElementNS(NS, "polyline");
  polyline.setAttribute("points", linePoints);
  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke", "#e6bc78");
  polyline.setAttribute("stroke-width", "2");
  polyline.setAttribute("stroke-linejoin", "round");
  polyline.setAttribute("stroke-linecap", "round");
  svg.append(polyline);

  const activePointIndex = Math.min(points.length - 1, activeIndex + 1);
  points.forEach((point, index) => {
    const x = xAt(index);
    const y = yAt(point.rate);
    const circle = document.createElementNS(NS, "circle");
    circle.setAttribute("cx", String(x));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", index === activePointIndex ? "5" : "3");
    circle.setAttribute("fill", index === activePointIndex ? "#f4dfb0" : "#10151c");
    circle.setAttribute("stroke", "#e6bc78");
    circle.setAttribute("stroke-width", index === activePointIndex ? "2" : "1.4");
    const title = document.createElementNS(NS, "title");
    title.textContent = `${point.label}：你的理论胜率 ${(point.rate * 100).toFixed(1)}%`;
    circle.append(title);
    svg.append(circle);

    if (index === activePointIndex) {
      const guide = document.createElementNS(NS, "line");
      guide.setAttribute("x1", String(x));
      guide.setAttribute("x2", String(x));
      guide.setAttribute("y1", String(pad.top));
      guide.setAttribute("y2", String(pad.top + height));
      guide.setAttribute("stroke", "rgba(230,188,120,.22)");
      guide.setAttribute("stroke-dasharray", "3 5");
      svg.insertBefore(guide, polyline);
    }

    const showLabel = points.length <= 13 || index === 0 || index === points.length - 1 || index === activePointIndex;
    if (showLabel) {
      const xLabel = document.createElementNS(NS, "text");
      xLabel.setAttribute("x", String(x));
      xLabel.setAttribute("y", String(220 - 9));
      xLabel.setAttribute("text-anchor", "middle");
      xLabel.setAttribute("fill", index === activePointIndex ? "rgba(230,188,120,.92)" : "rgba(184,183,175,.55)");
      xLabel.setAttribute("font-size", "9");
      xLabel.textContent = point.label;
      svg.append(xLabel);
    }
  });
}

/* ==========================================================================
   事件绑定
    ========================================================================== */

function bindEvents() {
  $("menu-story").addEventListener("click", openStoryHub);
  $("menu-versus").addEventListener("click", () => showScreen("versus"));
  $("menu-settings").addEventListener("click", () => {
    applyDebugAvailability();
    applyLiveOddsAvailability();
    applySfxAvailability();
    showScreen("settings");
  });
  $("settings-back").addEventListener("click", () => showScreen("home"));
  $("versus-back").addEventListener("click", () => showScreen("home"));
  $("story-back").addEventListener("click", () => showScreen("home"));
  $("guide-back").addEventListener("click", () => showScreen("settings"));
  $("guide-open").addEventListener("click", openGuide);
  ui.achievementsOpen.addEventListener("click", openAchievements);
  ui.achievementsClose.addEventListener("click", closeAchievements);
  ui.achievementsReset.addEventListener("click", () => {
    openConfirm({
      title: "重置成就进度？",
      text: "所有成就与快枪手连续计数将清空。这个操作不能撤销。",
      okText: "重置",
      cancelText: "取消",
      danger: true,
      onOk: resetAchievements,
    });
  });
  ui.achievementsOverlay.addEventListener("click", (event) => {
    if (event.target === ui.achievementsOverlay) closeAchievements();
  });
  ui.menuCredits.addEventListener("click", openCreditsStatic);
  ui.creditsStaticClose.addEventListener("click", closeCreditsStatic);
  ui.creditsStaticOverlay.addEventListener("click", (event) => {
    if (event.target === ui.creditsStaticOverlay) closeCreditsStatic();
  });
  ui.creditsHint.addEventListener("click", skipCredits);
  ui.creditsClose.addEventListener("click", closeCredits);
  $("player-type-overlay").addEventListener("click", (event) => {
    const button = event.target.closest("[data-player-type]");
    if (button) choosePlayerType(button.dataset.playerType);
  });
  ui.tutorialClose.addEventListener("click", closeTutorial);
  ui.tutorialSkills.addEventListener("click", () => openSkillDetail([1, 2, 9, 11, 14], 0));
  ui.skillDetailPrev.addEventListener("click", () => {
    app.skillDetailIndex = Math.max(0, app.skillDetailIndex - 1);
    renderSkillDetail();
  });
  ui.skillDetailNext.addEventListener("click", () => {
    app.skillDetailIndex = Math.min(app.skillDetailList.length - 1, app.skillDetailIndex + 1);
    renderSkillDetail();
  });
  ui.skillDetailClose.addEventListener("click", closeSkillDetail);
  ui.skillDetailOverlay.addEventListener("click", (event) => {
    if (event.target === ui.skillDetailOverlay) closeSkillDetail();
  });
  ui.storyEnding.addEventListener("click", (event) => {
    const button = event.target.closest("[data-ending]");
    if (button) chooseStoryEnding(button.dataset.ending);
  });
  $("start-single").addEventListener("click", enterSinglePlayer);
  $("menu-exit").addEventListener("click", requestExitGame);
  $("exit-back").addEventListener("click", () => showScreen("home"));

  ui.storySlots.addEventListener("click", (event) => {
    const button = event.target.closest("[data-story-slot]");
    if (!button) return;
    const index = Number(button.dataset.storySlot);
    if (index < 1 || index > 3) return;
    loadStorySlot(index);
    toast(`已切换到存档 ${index}。`);
  });
  ui.storyChapters.addEventListener("click", (event) => {
    const card = event.target.closest("[data-chapter]");
    if (!card || card.disabled) return;
    openStoryDifficulty(card.dataset.chapter);
  });
  ui.storySave.addEventListener("click", () => persistStoryProgress());
  ui.storyReset.addEventListener("click", () => {
    openConfirm({
      title: `清空存档 ${app.storySlot}？`,
      text: "这会删除该存档的章节进度，无法恢复。",
      okText: "清空存档",
      cancelText: "保留存档",
      danger: true,
      onOk: resetStorySlot,
    });
  });

  ui.storyDifficultyGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-story-difficulty]");
    if (!button) return;
    app.difficulty = getDifficulty(button.dataset.storyDifficulty).key;
    saveDifficultyPreference(app.difficulty);
    applyStoryDifficultySelection();
  });
  ui.storyDifficultyCancel.addEventListener("click", closeStoryDifficulty);
  ui.storyDifficultyStart.addEventListener("click", () => {
    if (!app.storyPendingChapter) return;
    void beginStoryChapter(app.storyPendingChapter, app.difficulty).catch((error) => {
      console.error("[结] 故事章节启动失败：", error);
      toast("章节启动失败，请返回重试。");
    });
  });
  ui.storyDifficulty.addEventListener("click", (event) => {
    if (event.target === ui.storyDifficulty) closeStoryDifficulty();
  });

  ui.storyDialogue.addEventListener("click", () => {
    if (!app.dialogue) return;
    stopStoryHold();
    advanceStoryDialogue();
  });
  $("story-dialogue-exit").addEventListener("click", (event) => {
    event.stopPropagation();
    stopStoryHold();
    requestExitStoryChapter();
  });
  ui.storyFailRetry.addEventListener("click", retryStoryBattle);
  ui.storyFailExit.addEventListener("click", () => {
    ui.storyFail.hidden = true;
    exitStoryChapter();
  });
  ui.storyCompleteBack.addEventListener("click", () => {
    if (app.story?.chapter?.isFinale) {
      ui.storyComplete.hidden = true;
      startCreditsRoll(true);
      return;
    }
    ui.storyComplete.hidden = true;
    exitStoryChapter();
  });
  ui.storyContinueBtn.addEventListener("click", continueStory);
  ui.storyBattleStartBtn.addEventListener("click", () => {
    void beginPendingBattle();
  });
  ui.bossPhaseContinue.addEventListener("click", continueBossPhase);

  document.addEventListener("keydown", (event) => {
    if (ui.creditsOverlay.hidden) return;
    if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      event.stopImmediatePropagation();
      skipCredits();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeCredits();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    if (!ui.bossPhaseOverlay.hidden && (event.code === "Space" || event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      continueBossPhase();
      return;
    }
    if (!ui.storyBattleStart.hidden && (event.code === "Space" || event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      void beginPendingBattle();
      return;
    }
    if (app.storyContinue && (event.code === "Space" || event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      continueStory();
      return;
    }
    if (!app.dialogue) return;
    if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) startStoryHold();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      stopStoryHold();
      advanceStoryDialogue();
    }
  });
  document.addEventListener("keyup", (event) => {
    if (event.code === "Space" || event.key === " ") {
      const wasTap = !app.storyHoldFired;
      stopStoryHold();
      app.storyHoldFired = false;
      if (wasTap && app.dialogue) advanceStoryDialogue();
    }
  });
  window.addEventListener("blur", stopStoryHold);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopStoryHold();
  });

  ui.difficultyGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-difficulty]");
    if (!button) return;
    const mode = getDifficulty(button.dataset.difficulty);
    if (app.difficulty === mode.key) return;
    app.difficulty = mode.key;
    saveDifficultyPreference(mode.key);
    applyDifficulty();
  });

  ui.debugToggle.addEventListener("change", () => {
    if (ui.debugToggle.checked && !hasDebugAccess()) {
      ui.debugToggle.checked = false;
      applyDebugAvailability();
      openDebugKey();
      return;
    }
    app.debugEnabled = ui.debugToggle.checked;
    saveDebugPreference(app.debugEnabled);
    if (app.debugEnabled) unlockAchievement("hacker");
    applyDebugAvailability();
    audio.ui("toggle");
    toast(app.debugEnabled ? "Debug 模式已开启：战斗中会出现 DEBUG 面板。" : "Debug 模式已关闭。");
  });

  ui.debugKeySubmit.addEventListener("click", submitDebugKey);
  ui.debugKeyCancel.addEventListener("click", () => {
    closeDebugKey();
    ui.debugToggle.checked = false;
    applyDebugAvailability();
  });
  ui.debugKeyInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitDebugKey();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeDebugKey();
      ui.debugToggle.checked = false;
      applyDebugAvailability();
    }
  });
  ui.debugKeyOverlay.addEventListener("click", (event) => {
    if (event.target === ui.debugKeyOverlay) {
      closeDebugKey();
      ui.debugToggle.checked = false;
      applyDebugAvailability();
    }
  });

  ui.liveOddsToggle.addEventListener("change", () => {
    saveLiveOddsPreference(ui.liveOddsToggle.checked);
    applyLiveOddsAvailability();
    audio.ui("toggle");
    toast(ui.liveOddsToggle.checked ? "战斗界面将显示实时胜率。" : "战斗界面已隐藏实时胜率。");
  });

  ui.sfxToggle.addEventListener("change", () => {
    const enabled = ui.sfxToggle.checked;
    audio.setEnabled(enabled);
    applySfxAvailability();
    toast(enabled ? "游戏音效已开启。" : "游戏音效已关闭。");
  });

  ui.debugFab.addEventListener("click", toggleDebugPanel);
  ui.debugClose.addEventListener("click", closeDebugPanel);
  ui.debugFill.addEventListener("click", fillDebugStats);
  ui.debugForceLock.addEventListener("click", lockForcedAi);
  ui.debugForceClear.addEventListener("click", clearForcedAi);
  ui.debugControls.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-side][data-stat]");
    if (!button) return;
    applyDebugDelta(
      Number(button.dataset.side),
      button.dataset.stat,
      Number(button.dataset.delta),
    );
  });
  ui.debugControls.addEventListener("change", (event) => {
    const input = event.target.closest("input[data-side][data-stat]");
    if (!input) return;
    applyDebugValue(
      Number(input.dataset.side),
      input.dataset.stat,
      input.value,
    );
  });
  ui.debugControls.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const input = event.target.closest("input[data-side][data-stat]");
    if (!input) return;
    event.preventDefault();
    input.blur();
  });

  for (const button of document.querySelectorAll("[data-locked-message]")) {
    button.addEventListener("click", () => handleLockedClick(button));
  }

  ui.skillGrid.addEventListener("click", (event) => {
    const tile = event.target.closest("button.skill[data-sid]");
    if (!tile || tile.disabled) return;
    handleSkillClick(Number(tile.dataset.sid));
  });

  ui.skillGrid.addEventListener("pointerover", (event) => {
    const tile = event.target.closest("button.skill[data-sid]");
    if (!tile) return;
    const sk = SKILLS[Number(tile.dataset.sid)];
    if (!sk) return;
    const suffix = tile.disabled ? " · 当前不可用" : "";
    setHint(describeSkill(sk) + suffix, true);
  });
  ui.skillGrid.addEventListener("pointerleave", resetHint);
  ui.skillGrid.addEventListener("focusin", (event) => {
    const tile = event.target.closest("button.skill[data-sid]");
    if (!tile) return;
    const sk = SKILLS[Number(tile.dataset.sid)];
    if (sk) setHint(describeSkill(sk) + (tile.disabled ? " · 当前不可用" : ""), true);
  });
  ui.skillGrid.addEventListener("focusout", (event) => {
    if (!ui.skillGrid.contains(event.relatedTarget)) resetHint();
  });

  ui.hitMinus.addEventListener("click", () => adjustHits(-1));
  ui.hitPlus.addEventListener("click", () => adjustHits(1));
  ui.dockCancel.addEventListener("click", closeDock);
  ui.dockConfirm.addEventListener("click", () => {
    if (!app.selected) return;
    const { sid } = app.selected;
    const n = app.pendingN;
    void commitAction(sid, n);
  });

  ui.actionDock.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      ui.dockConfirm.click();
    }
  });

  $("battle-restart").addEventListener("click", restartBattle);
  $("battle-exit").addEventListener("click", leaveBattle);
  $("result-replay").addEventListener("click", openReplay);
  ui.replayClose.addEventListener("click", closeReplay);
  ui.replayBack.addEventListener("click", closeReplay);
  ui.replayPrev.addEventListener("click", () => setReplayIndex(app.replayIndex - 1));
  ui.replayNext.addEventListener("click", () => setReplayIndex(app.replayIndex + 1));
  ui.replay.addEventListener("click", (event) => {
    if (event.target === ui.replay) closeReplay();
  });
  $("result-again").addEventListener("click", () => {
    hideReplay();
    hideResult();
    startBattle();
  });
  $("result-back").addEventListener("click", () => {
    hideReplay();
    hideResult();
    app.game = null;
    showScreen("versus");
  });

  ui.confirmCancel.addEventListener("click", closeConfirm);
  ui.confirmOk.addEventListener("click", () => {
    const action = app.confirmAction;
    closeConfirm();
    if (action) action();
  });
  ui.confirm.addEventListener("click", (event) => {
    if (event.target === ui.confirm) closeConfirm();
  });

  ui.loadingCancel.addEventListener("click", () => {
    app.loadAttempt += 1;
    app.loading = false;
    app.tables = null;
    ui.loading.hidden = true;
    showScreen("versus");
  });

  document.addEventListener("pointerdown", () => {
    void audio.unlock();
  }, { capture: true, passive: true });
  document.addEventListener("keydown", () => {
    void audio.unlock();
  }, { capture: true });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.matches(".skill, .debug-line button, .replay-timeline-btn, .replay-round-control button")) {
      return;
    }
    if (button.dataset.lockedMessage) {
      audio.ui("locked");
      return;
    }
    audio.ui(button.id === "battle-exit" ? "back" : "tap");
  });

  document.addEventListener("keydown", (event) => {
    if (!ui.replay.hidden) {
      if (event.key === "Escape") {
        audio.ui("back");
        closeReplay();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setReplayIndex(app.replayIndex - 1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setReplayIndex(app.replayIndex + 1);
        return;
      }
    }
    if (event.key !== "Escape") return;
    if (!ui.confirm.hidden) {
      audio.ui("back");
      closeConfirm();
      return;
    }
    if (!ui.actionDock.hidden) {
      audio.ui("back");
      closeDock();
      return;
    }
    if (!ui.debugConsole.hidden) {
      audio.ui("back");
      closeDebugPanel();
    }
  });
}

/* ==========================================================================
   Boot
   ========================================================================== */

const missingUi = Object.entries(ui).filter(([, element]) => !element).map(([key]) => key);
if (missingUi.length > 0) {
  throw new Error(`界面元素缺失：${missingUi.join(", ")}`);
}

applyDebugAvailability();
applyLiveOddsAvailability();
applySfxAvailability();
applyDifficulty();
bindEvents();
showScreen("home");
window.__JIE_FX__ = fx;
window.__JIE_AUDIO__ = audio;
