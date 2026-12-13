
const $ = (sel) => document.querySelector(sel);
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));
const dateTime = new Intl.DateTimeFormat(navigator.language, {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit'
});
document.documentElement.lang = t('language');
document.querySelectorAll('[data-i18n]').forEach(element => {
  element.textContent = t(element.dataset.i18n);
});

const btnStart = $('#btnStart');
const btnStop = $('#btnStop');
const statusDot = $('#statusDot');
const statusText = $('#statusText');
const progressSection = $('#progressSection');
const progressFill = $('#progressFill');
const progressCount = $('#progressCount');
const progressLabel = $('#progressLabel');
const currentQuery = $('#currentQuery');
const settingsPanel = $('#settingsPanel');
const autoStart = $('#autoStart');
const searchCountInput = $('#searchCount');
const typingSpeedSlider = $('#typingSpeed');
const typingSpeedVal = $('#typingSpeedVal');
const delaySlider = $('#delayBetween');
const delayVal = $('#delayBetweenVal');
const logToggle = $('#logToggle');
const logContent = $('#logContent');
const logArrow = $('#logArrow');
const logMessages = $('#logMessages');

function readConfig() {
  return {
    totalSearches: Math.min(100, Math.max(1, parseInt(searchCountInput.value) || 33)),
    typingSpeed: Number(typingSpeedSlider.value),
    delayBetween: Number(delaySlider.value),
  };
}

function updateLabels() {
  typingSpeedVal.textContent = typingSpeedSlider.value;
  delayVal.textContent = delaySlider.value;
}

function saveConfig() {
  updateLabels();
  updateUI();
  chrome.storage.local.set({ searchConfig: readConfig() });
}

autoStart.addEventListener('change', () => {
  chrome.storage.local.set({ autoStart: autoStart.checked });
});
settingsPanel.addEventListener('input', saveConfig);
searchCountInput.addEventListener('change', () => {
  searchCountInput.value = readConfig().totalSearches;
});

$('#btnPlus').addEventListener('click', () => {
  searchCountInput.value = Math.min(100, parseInt(searchCountInput.value || 0) + 1);
  saveConfig();
});
$('#btnMinus').addEventListener('click', () => {
  searchCountInput.value = Math.max(1, parseInt(searchCountInput.value || 2) - 1);
  saveConfig();
});

logToggle.addEventListener('click', () => {
  const isOpen = logContent.style.display !== 'none';
  logContent.style.display = isOpen ? 'none' : 'block';
  logArrow.classList.toggle('open', !isOpen);
});

let state = {};
let logs = [];
let today = new Date().toDateString();

function updateClock() {
  const now = new Date();
  $('#clock').textContent = dateTime.format(now);
  if (today !== now.toDateString()) {
    today = now.toDateString();
    renderLogs();
    updateUI();
  }
}

function renderLogs() {
  logMessages.replaceChildren();
  if (state.day !== today) return;
  for (const log of logs) {
    const entry = document.createElement('div');
    entry.className = `log-entry ${log.type}`;
    entry.textContent = Number.isFinite(log.timestamp)
      ? `[${dateTime.format(log.timestamp)}] ${log.text}`
      : log.text.replace(/^\[(?:\d{2}\/\d{2}\/\d{4} )?(\d{1,2}):(\d{2}):(\d{2})\]/,
          (_, h, m, s) => `[${dateTime.format(new Date().setHours(h, m, s, 0))}]`);
    logMessages.appendChild(entry);
  }
}

function updateUI() {
  const isToday = state.day === today;
  const running = state.isRunning === true;
  const finished = isToday ? state.finished || 0 : 0;
  const target = running ? state.totalSearches : readConfig().totalSearches;
  const reached = finished >= target;

  btnStart.style.display = running ? 'none' : 'flex';
  btnStop.style.display = running ? 'flex' : 'none';
  settingsPanel.style.display = running ? 'none' : 'flex';
  btnStart.disabled = reached;
  $('#startLabel').textContent = t(reached ? 'reached' : finished ? 'resume' : 'start');
  statusDot.className = 'status-indicator';
  statusText.textContent = t('ready');
  progressSection.style.display = isToday ? 'block' : 'none';
  progressCount.textContent = `${finished}/${target}`;
  progressFill.style.width = `${Math.min(100, finished / target * 100)}%`;
  progressLabel.textContent = t('finished');
  currentQuery.textContent = '';

  if (running) {
    statusDot.classList.add('running');
    statusText.textContent = t('running');
    progressLabel.textContent = state.statusMessage || t('starting');
    currentQuery.textContent = state.currentQuery ? `"${state.currentQuery}"` : '';
  } else if (isToday) {
    if (reached) {
      statusText.textContent = t('completed', finished);
    } else if (state.stopped || state.paused) {
      statusText.textContent = t(state.stopped ? 'stopped' : 'paused');
    } else if (state.error) {
      statusText.textContent = t('error');
      statusDot.classList.add('error');
    }
  }
}

updateClock();
setInterval(updateClock, 1000);

chrome.storage.local.get(['searchState', 'searchLogs', 'searchConfig', 'autoStart'], (data) => {
  autoStart.checked = data.autoStart !== false;
  if (data.searchConfig) {
    searchCountInput.value = data.searchConfig.totalSearches;
    typingSpeedSlider.value = data.searchConfig.typingSpeed;
    delaySlider.value = data.searchConfig.delayBetween;
    updateLabels();
  }
  state = data.searchState || {};
  logs = data.searchLogs || [];
  updateUI();
  renderLogs();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.searchState) {
    state = changes.searchState.newValue || {};
    updateUI();
  }
  if (changes.searchLogs) {
    logs = changes.searchLogs.newValue || [];
    renderLogs();
  }
});

btnStart.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'start', config: readConfig() });
});

btnStop.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'stop' });
});
