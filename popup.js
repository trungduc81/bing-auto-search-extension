
const $ = (sel) => document.querySelector(sel);
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));
const dateTime = new Intl.DateTimeFormat(navigator.language, {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit'
});
document.documentElement.lang = t('language');
$('.version').textContent = 'v' + chrome.runtime.getManifest().version;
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
const autoStart = $('#autoStart');
const logToggle = $('#logToggle');
const logContent = $('#logContent');
const logArrow = $('#logArrow');
const logMessages = $('#logMessages');

autoStart.addEventListener('change', () => {
  chrome.storage.local.set({ autoStart: autoStart.checked });
});

logToggle.addEventListener('click', () => {
  const isOpen = logContent.style.display !== 'none';
  logContent.style.display = isOpen ? 'none' : 'block';
  logArrow.classList.toggle('open', !isOpen);
});

let state = {};
let logs = [];
let firstStart = false;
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
  const finished = isToday ? state.finished || 0 : 0;
  const target = DAILY_TARGET;
  const reached = finished >= target;
  const running = isToday && state.isRunning === true && !reached;

  btnStart.style.display = running ? 'none' : 'flex';
  btnStop.style.display = running ? 'flex' : 'none';
  btnStart.disabled = reached;
  const resumable = isToday && (finished || state.error || state.paused);
  $('#startLabel').textContent = t(reached ? 'reached' : resumable ? 'resume' : 'start');
  statusDot.className = 'status-indicator';
  statusText.textContent = t(firstStart ? 'firstStart' : 'ready');
  progressSection.style.display = isToday ? 'block' : 'none';
  progressCount.textContent = `${Math.min(finished, target)}/${target}`;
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

chrome.storage.local.get(['searchState', 'searchLogs', 'autoStart'], (data) => {
  autoStart.checked = data.autoStart !== false;
  firstStart = data.autoStart === undefined;
  state = data.searchState || {};
  logs = data.searchLogs || [];
  updateUI();
  renderLogs();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.autoStart) {
    firstStart = changes.autoStart.newValue === undefined;
    autoStart.checked = changes.autoStart.newValue !== false;
    updateUI();
  }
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
  chrome.runtime.sendMessage({ action: 'start' });
});

btnStop.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'stop' });
});
