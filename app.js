const STORAGE_SETTINGS_KEY = "pomodoro.settings.v1";
const STORAGE_STATS_KEY = "pomodoro.stats.v1";
const STORAGE_TASK_KEY = "pomodoro.task.v1";
const STORAGE_THEME_KEY = "pomodoro.theme.v1";

const DEFAULT_SETTINGS = {
  focus: 25,
  short: 5,
  long: 15,
  longBreakInterval: 4,
  autoStart: false,
  sound: true,
  notify: false,
};

const MODE_LABELS = {
  focus: "집중 시간",
  short: "짧은 휴식",
  long: "긴 휴식",
};

const RING_RADIUS = 116;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// Elements
const body = document.body;
const modeTabs = document.querySelectorAll(".mode-tab");
const modeLabel = document.getElementById("modeLabel");
const timeDisplay = document.getElementById("timeDisplay");
const ringProgress = document.getElementById("ringProgress");
const cycleDots = document.getElementById("cycleDots");
const startPauseBtn = document.getElementById("startPauseBtn");
const resetBtn = document.getElementById("resetBtn");
const skipBtn = document.getElementById("skipBtn");
const taskInput = document.getElementById("taskInput");

const quickFocus = document.getElementById("quickFocus");
const quickShort = document.getElementById("quickShort");
const quickLong = document.getElementById("quickLong");

const statSessions = document.getElementById("statSessions");
const statMinutes = document.getElementById("statMinutes");

const themeToggle = document.getElementById("themeToggle");
const settingsBtn = document.getElementById("settingsBtn");
const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const resetStatsBtn = document.getElementById("resetStatsBtn");
const testSoundBtn = document.getElementById("testSoundBtn");
const presetBtns = document.querySelectorAll(".preset-btn");

const settingFocus = document.getElementById("settingFocus");
const settingShort = document.getElementById("settingShort");
const settingLong = document.getElementById("settingLong");
const settingInterval = document.getElementById("settingInterval");
const settingAutoStart = document.getElementById("settingAutoStart");
const settingSound = document.getElementById("settingSound");
const settingNotify = document.getElementById("settingNotify");
const toastEl = document.getElementById("toast");

// State
let settings = loadSettings();
let stats = loadStats();
let mode = "focus";
let totalSeconds = getDurationSeconds("focus");
let remainingSeconds = totalSeconds;
let isRunning = false;
let endTimestamp = null;
let timerId = null;
let toastTimer = null;
let audioCtx = null;

ringProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;

function todayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function clamp(val, min, max, fallback) {
  const n = Number.parseInt(val, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      focus: clamp(parsed.focus, 1, 120, DEFAULT_SETTINGS.focus),
      short: clamp(parsed.short, 1, 60, DEFAULT_SETTINGS.short),
      long: clamp(parsed.long, 1, 90, DEFAULT_SETTINGS.long),
      longBreakInterval: clamp(parsed.longBreakInterval, 2, 10, DEFAULT_SETTINGS.longBreakInterval),
      autoStart: Boolean(parsed.autoStart),
      sound: parsed.sound !== undefined ? Boolean(parsed.sound) : DEFAULT_SETTINGS.sound,
      notify: Boolean(parsed.notify),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettingsToStorage() {
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
}

function loadStats() {
  const key = todayKey();
  try {
    const raw = localStorage.getItem(STORAGE_STATS_KEY);
    if (!raw) return { date: key, sessions: 0, minutes: 0 };
    const parsed = JSON.parse(raw);
    if (parsed.date !== key) {
      return { date: key, sessions: 0, minutes: 0 };
    }
    return {
      date: key,
      sessions: Number(parsed.sessions) || 0,
      minutes: Number(parsed.minutes) || 0,
    };
  } catch {
    return { date: key, sessions: 0, minutes: 0 };
  }
}

function saveStats() {
  stats.date = todayKey();
  localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify(stats));
}

function getDurationSeconds(targetMode) {
  return settings[targetMode] * 60;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTotalMinutes(totalMinutes) {
  if (totalMinutes < 60) return `${totalMinutes}분`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2400);
}

function playChime() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);

      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.55);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.58);
    });
  } catch {
    // Ignore audio errors on restricted devices
  }
}

function sendNotification(title, bodyText) {
  if (!settings.notify || !("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification(title, { body: bodyText });
  }
}

function updateCycleDots() {
  const interval = settings.longBreakInterval;
  const filled = stats.sessions % interval;
  const showAll = mode !== "focus" && stats.sessions > 0 && filled === 0;
  cycleDots.innerHTML = "";
  for (let i = 0; i < interval; i++) {
    const dot = document.createElement("span");
    dot.className = "cycle-dot" + (showAll || i < filled ? " done" : "");
    cycleDots.appendChild(dot);
  }
}

function render() {
  body.dataset.mode = mode;
  modeLabel.textContent = MODE_LABELS[mode];
  const formatted = formatTime(remainingSeconds);
  timeDisplay.textContent = formatted;
  startPauseBtn.textContent = isRunning ? "일시정지" : "시작";

  const progress = totalSeconds > 0 ? 1 - remainingSeconds / totalSeconds : 0;
  const offset = RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, progress)));
  ringProgress.style.strokeDashoffset = `${offset}`;

  modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  quickFocus.value = settings.focus;
  quickShort.value = settings.short;
  quickLong.value = settings.long;

  statSessions.textContent = `${stats.sessions}회`;
  statMinutes.textContent = formatTotalMinutes(stats.minutes);
  updateCycleDots();

  document.title = isRunning
    ? `${formatted} · ${MODE_LABELS[mode]} - 포모도로`
    : `포모도로 타이머`;
}

function stopTimer() {
  isRunning = false;
  endTimestamp = null;
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function switchMode(nextMode, autoStartNext = false) {
  stopTimer();
  mode = nextMode;
  totalSeconds = getDurationSeconds(mode);
  remainingSeconds = totalSeconds;
  render();
  if (autoStartNext) {
    startTimer();
  }
}

function completePhase() {
  stopTimer();
  if (settings.sound) playChime();

  if (mode === "focus") {
    stats.sessions += 1;
    stats.minutes += settings.focus;
    saveStats();

    const isLongBreak = stats.sessions % settings.longBreakInterval === 0;
    const nextMode = isLongBreak ? "long" : "short";
    const msg = isLongBreak
      ? `집중 완료! ${settings.long}분 긴 휴식을 시작해요.`
      : `집중 완료! ${settings.short}분 휴식을 시작해요.`;
    showToast(msg);
    sendNotification("집중 시간 종료", msg);
    switchMode(nextMode, settings.autoStart);
  } else {
    const msg = `휴식 끝! 다시 ${settings.focus}분 집중해볼까요?`;
    showToast(msg);
    sendNotification("휴식 시간 종료", msg);
    switchMode("focus", settings.autoStart);
  }
}

function tick() {
  if (!isRunning || endTimestamp === null) return;
  const diff = (endTimestamp - Date.now()) / 1000;
  if (diff <= 0) {
    remainingSeconds = 0;
    render();
    completePhase();
    return;
  }
  remainingSeconds = diff;
  render();
}

function startTimer() {
  if (isRunning) return;
  if (remainingSeconds <= 0) {
    remainingSeconds = totalSeconds;
  }
  isRunning = true;
  endTimestamp = Date.now() + remainingSeconds * 1000;
  timerId = setInterval(tick, 250);
  render();
}

function pauseTimer() {
  if (!isRunning) return;
  if (endTimestamp !== null) {
    remainingSeconds = Math.max(0, (endTimestamp - Date.now()) / 1000);
  }
  stopTimer();
  render();
}

function toggleTimer() {
  if (isRunning) pauseTimer();
  else startTimer();
}

function resetTimer() {
  stopTimer();
  totalSeconds = getDurationSeconds(mode);
  remainingSeconds = totalSeconds;
  render();
}

function skipPhase() {
  if (mode === "focus") {
    const nextMode =
      stats.sessions > 0 && (stats.sessions + 1) % settings.longBreakInterval === 0
        ? "long"
        : "short";
    switchMode(nextMode, false);
  } else {
    switchMode("focus", false);
  }
}

function applyDurationChange(targetMode, value, min, max) {
  const nextVal = clamp(value, min, max, settings[targetMode]);
  settings[targetMode] = nextVal;
  saveSettingsToStorage();
  if (mode === targetMode && !isRunning) {
    totalSeconds = getDurationSeconds(targetMode);
    remainingSeconds = totalSeconds;
  }
  render();
}

// Modal controls
function openSettings() {
  settingFocus.value = settings.focus;
  settingShort.value = settings.short;
  settingLong.value = settings.long;
  settingInterval.value = settings.longBreakInterval;
  settingAutoStart.checked = settings.autoStart;
  settingSound.checked = settings.sound;
  settingNotify.checked = settings.notify;
  settingsModal.classList.remove("hidden");
}

function closeSettings() {
  settingsModal.classList.add("hidden");
}

function saveSettingsFromModal() {
  settings.focus = clamp(settingFocus.value, 1, 120, DEFAULT_SETTINGS.focus);
  settings.short = clamp(settingShort.value, 1, 60, DEFAULT_SETTINGS.short);
  settings.long = clamp(settingLong.value, 1, 90, DEFAULT_SETTINGS.long);
  settings.longBreakInterval = clamp(
    settingInterval.value,
    2,
    10,
    DEFAULT_SETTINGS.longBreakInterval
  );
  settings.autoStart = settingAutoStart.checked;
  settings.sound = settingSound.checked;
  settings.notify = settingNotify.checked;

  saveSettingsToStorage();
  if (!isRunning) {
    totalSeconds = getDurationSeconds(mode);
    remainingSeconds = totalSeconds;
  }
  render();
  closeSettings();
  showToast("설정이 저장되었어요.");
}

// Theme
function initTheme() {
  const saved = localStorage.getItem(STORAGE_THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = saved ? saved === "dark" : prefersDark;
  body.classList.toggle("dark", isDark);
}

themeToggle.addEventListener("click", () => {
  const isDark = body.classList.toggle("dark");
  localStorage.setItem(STORAGE_THEME_KEY, isDark ? "dark" : "light");
});

// Events
modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.mode;
    if (target === mode) return;
    switchMode(target, false);
  });
});

startPauseBtn.addEventListener("click", toggleTimer);
resetBtn.addEventListener("click", resetTimer);
skipBtn.addEventListener("click", skipPhase);

quickFocus.addEventListener("change", () =>
  applyDurationChange("focus", quickFocus.value, 1, 120)
);
quickShort.addEventListener("change", () =>
  applyDurationChange("short", quickShort.value, 1, 60)
);
quickLong.addEventListener("change", () =>
  applyDurationChange("long", quickLong.value, 1, 90)
);

taskInput.value = localStorage.getItem(STORAGE_TASK_KEY) || "";
taskInput.addEventListener("input", () => {
  localStorage.setItem(STORAGE_TASK_KEY, taskInput.value);
});

settingsBtn.addEventListener("click", openSettings);
closeSettingsBtn.addEventListener("click", closeSettings);
settingsModal.addEventListener("click", (e) => {
  if (e.target === settingsModal) closeSettings();
});
saveSettingsBtn.addEventListener("click", saveSettingsFromModal);

testSoundBtn.addEventListener("click", () => {
  playChime();
});

settingNotify.addEventListener("change", async () => {
  if (!settingNotify.checked) return;
  if (!("Notification" in window)) {
    settingNotify.checked = false;
    showToast("이 브라우저는 알림을 지원하지 않아요.");
    return;
  }
  if (Notification.permission === "default") {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      settingNotify.checked = false;
      showToast("알림 권한이 허용되지 않았어요.");
    }
  } else if (Notification.permission === "denied") {
    settingNotify.checked = false;
    showToast("브라우저 설정에서 알림을 허용해 주세요.");
  }
});

presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    settingFocus.value = btn.dataset.focus;
    settingShort.value = btn.dataset.short;
    settingLong.value = btn.dataset.long;
  });
});

resetStatsBtn.addEventListener("click", () => {
  stats = { date: todayKey(), sessions: 0, minutes: 0 };
  saveStats();
  render();
  showToast("오늘 기록이 초기화되었어요.");
});

document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (!settingsModal.classList.contains("hidden")) {
    if (e.key === "Escape") closeSettings();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    toggleTimer();
  } else if (e.key.toLowerCase() === "r") {
    resetTimer();
  } else if (e.key.toLowerCase() === "s") {
    skipPhase();
  }
});

// Check date rollover periodically
setInterval(() => {
  const current = todayKey();
  if (stats.date !== current) {
    stats = { date: current, sessions: 0, minutes: 0 };
    saveStats();
    render();
  }
}, 60_000);

initTheme();
render();
