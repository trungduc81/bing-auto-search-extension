
importScripts('config.js');

const RECOVERY_ALARM = 'resume-search';
const MIDNIGHT_ALARM = 'local-midnight';
// Chrome throttles timers in hidden tabs. Allow 90 s for typing and navigation together.
const SEARCH_TIMEOUT_MS = 90000;
let activeRun = null;
let pendingStop = null;
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));

function scheduleMidnight() {
  const next = new Date();
  next.setHours(24, 0, 0, 0);
  return chrome.alarms.create(MIDNIGHT_ALARM, { when: next.getTime() });
}

let stateQueue = Promise.resolve();

function updateState(state, message, type = 'info') {
  const snapshot = structuredClone(state);
  const write = stateQueue.then(() => persistState(snapshot, message, type));
  stateQueue = write.catch(() => {});
  return write;
}

async function persistState(state, message, type) {
  const changes = { searchState: state };
  if (message) {
    const data = await chrome.storage.local.get(['searchState', 'searchLogs']);
    const logs = data.searchState?.day === state.day ? data.searchLogs || [] : [];
    const timestamp = Date.now();
    const entries = [message].flat().map(text => ({ timestamp, text, type }));
    changes.searchLogs = [...entries, ...logs];
  }
  await chrome.storage.local.set(changes);
  const text = state.completed ? '✓' : state.error ? '!' : String(state.finished);
  await chrome.action.setBadgeText({ text });
}

function randomDelay(minMs, maxMs = minMs) {
  return new Promise(resolve => {
    const delay = Math.floor(Math.random() * (maxMs - minMs)) + minMs;
    setTimeout(resolve, delay);
  });
}

function pageTimeout() {
  return Object.assign(new Error(t('pageTimeout')), { code: 'pageTimeout' });
}

async function waitForPage(tabId, run, query) {
  const deadline = Date.now() + (query ? SEARCH_TIMEOUT_MS : 20000);
  while (isActive(run) && Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete' && !tab.pendingUrl && tab.url) {
      const url = new URL(tab.url);
      if (url.origin === 'https://www.bing.com') {
        if (!query && url.pathname === '/') return;
        if (query && url.pathname === '/search' && url.searchParams.get('q') === query) return;
      }
    }
    await randomDelay(500);
  }
  if (isActive(run)) throw pageTimeout();
}

async function getBrowserWindow() {
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  return windows.find(window => !window.incognito);
}

async function sendToTab(tabId, message, timeoutMs) {
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(pageTimeout()), timeoutMs);
    });
    const response = await Promise.race([chrome.tabs.sendMessage(tabId, message), timeout]);
    if (!response?.ok) throw Object.assign(new Error(response?.error || t('submitFailed')), { code: response?.code });
  } finally {
    clearTimeout(timer);
  }
}

async function closeSearchTab(tabId) {
  if (tabId == null) return;
  await chrome.tabs.remove(tabId).catch(() => {});
  await chrome.storage.session.remove('searchTabId');
}

async function cleanOrphanTab() {
  const { searchTabId } = await chrome.storage.session.get('searchTabId');
  await closeSearchTab(searchTabId);
}

const startupCleanup = cleanOrphanTab();

async function resolveStartConditions(source, day) {
  const { searchState, autoStart } = await chrome.storage.local.get(['searchState', 'autoStart']);
  if (day !== new Date().toDateString()) return;
  const previous = searchState?.day === day ? searchState : null;
  if (!previous && searchState) await chrome.action.setBadgeText({ text: '' });
  const finished = previous?.finished ?? 0;

  if (finished >= DAILY_TARGET) {
    await chrome.alarms.clear(RECOVERY_ALARM);
    if (!previous.completed || previous.totalSearches !== DAILY_TARGET) {
      await updateState({ ...previous, totalSearches: DAILY_TARGET, isRunning: false, completed: true });
    }
    return;
  }

  if (source === 'manual') {
    if (autoStart === undefined) await chrome.storage.local.set({ autoStart: true });
  } else {
    if (source === 'recovery' && !previous?.isRunning) {
      await chrome.alarms.clear(RECOVERY_ALARM);
      return;
    }
    if (autoStart !== true) {
      if (previous?.isRunning) {
        await chrome.alarms.clear(RECOVERY_ALARM);
        await updateState({ ...previous, isRunning: false, paused: true }, t('previousPaused'));
      }
      return;
    }
    if (previous && !previous.isRunning && !previous.paused) return;
  }

  if (!(await getBrowserWindow())) {
    if (previous?.isRunning) {
      await chrome.alarms.clear(RECOVERY_ALARM);
      await updateState({ ...previous, isRunning: false, paused: true }, t('pausedLog', finished, DAILY_TARGET));
    }
    return;
  }

  return {
    day, totalSearches: DAILY_TARGET, finished, isRunning: true,
    usedQueries: previous?.usedQueries ?? [],
    remainingTopics: (previous?.remainingTopics ?? []).filter(topic => SEARCH_TOPICS.includes(topic)),
    consecutiveFailures: previous?.error ? 0 : previous?.consecutiveFailures ?? 0
  };
}

function isActive(run) {
  return !run.stopped && run.day === new Date().toDateString();
}

async function runOneSearch(run, state, tabCtx) {
  const browserWindow = await getBrowserWindow();
  if (!browserWindow) {
    state.paused = true;
    return;
  }
  if (!isActive(run)) return;
  const tab = await chrome.tabs.create({ windowId: browserWindow.id, url: 'https://www.bing.com/', active: false });
  tabCtx.id = tab.id;
  await chrome.storage.session.set({ searchTabId: tab.id });

  const wait = task => Promise.race([task, run.cancelled]);
  if (!isActive(run)) return;
  await wait(waitForPage(tab.id, run));
  if (!isActive(run)) return;
  await wait(Promise.all([
    sendToTab(tab.id, { action: 'search', query: state.currentQuery }, SEARCH_TIMEOUT_MS),
    waitForPage(tab.id, run, state.currentQuery)
  ]));
  if (!isActive(run)) return;
  await wait(randomDelay(1500, 3000));
  if (!isActive(run)) return;
  await updateState({ ...state, statusMessage: t('reading') });
  if (!isActive(run)) return;
  await wait(sendToTab(tab.id, { action: 'scroll' }, 20000));
  await wait(randomDelay(2000, 4000));
  if (isActive(run)) await chrome.tabs.get(tab.id);
}

async function handleSearchError(run, state, error, retries) {
  if (!isActive(run)) return false;
  if (!(await getBrowserWindow())) {
    state.paused = true;
    return false;
  }
  if (shouldRetry(error, retries)) {
    await updateState(state, t('retryLog', retries + 1, error.message));
    await Promise.race([randomDelay(3000, 5001), run.cancelled]);
    return isActive(run);
  }
  state.consecutiveFailures++;
  state.error = state.consecutiveFailures >= 3;
  if (state.error) state.isRunning = false;
  await updateState(state, t('skipLog', state.currentQuery, error.message), 'error');
  return false;
}

async function searchWithRetries(run, state) {
  for (let retries = 0; isActive(run); retries++) {
    const tabCtx = {};
    let failure;
    try {
      await runOneSearch(run, state, tabCtx);
    } catch (error) {
      failure = error;
    } finally {
      await closeSearchTab(tabCtx.id);
    }
    if (!failure) return isActive(run) && !state.paused;
    if (!(await handleSearchError(run, state, failure, retries))) return false;
  }
  return false;
}

async function finalizeRun(run, state) {
  state.isRunning = false;
  if (state.day !== new Date().toDateString()) {
    await updateState(state);
    await chrome.action.setBadgeText({ text: '' });
  } else if (state.finished === DAILY_TARGET) {
    await updateState({ ...state, completed: true },
      [t('completed', state.finished), `[${state.finished}/${DAILY_TARGET}] "${state.currentQuery}"`], 'success');
  } else if (run.stopped) {
    await saveStopped(state);
  } else if (state.error) {
    await updateState(state, t('failureLimit'), 'error');
  } else {
    await updateState({ ...state, paused: true }, t('pausedLog', state.finished, DAILY_TARGET));
  }
}

async function startSearching(source) {
  const day = new Date().toDateString();
  if (activeRun) {
    if (source === 'midnight') {
      activeRun.midnightPending = true;
      if (activeRun.day !== day) activeRun.stop();
    }
    return;
  }
  const run = { day, stopped: false };
  run.cancelled = new Promise(resolve => {
    run.stop = () => {
      run.stopped = true;
      resolve();
    };
  });
  activeRun = run;

  let state;
  try {
    await startupCleanup;
    await pendingStop;
    await cleanOrphanTab();
    state = await resolveStartConditions(source, run.day);
    if (!state) return;
    const startKey = source === 'manual' ? 'startLog' : 'autoLog';
    await updateState(state, state.finished || state.usedQueries.length
      ? t('resumeLog', state.finished, DAILY_TARGET) : t(startKey, DAILY_TARGET));
    await chrome.alarms.create(RECOVERY_ALARM, { periodInMinutes: 1 });

    while (isActive(run) && state.finished < DAILY_TARGET) {
      const { query, remainingTopics } = getRandomQuery(state);
      state.remainingTopics = remainingTopics;
      state.usedQueries.push(query);
      state.currentQuery = query;
      state.currentSearch = state.finished + 1;
      state.statusMessage = t('searching', state.currentSearch, DAILY_TARGET);
      await updateState(state);

      const success = await searchWithRetries(run, state);
      if (!isActive(run) || state.error || state.paused) break;
      if (success) {
        state.finished++;
        state.consecutiveFailures = 0;
        if (state.finished === DAILY_TARGET) break;
      }
      const seconds = randomInterval(10, 20);
      state.statusMessage = t('waiting', seconds);
      const log = success ? `[${state.finished}/${DAILY_TARGET}] "${query}"` : null;
      await updateState(state, log, 'success');
      await Promise.race([randomDelay(seconds * 1000), run.cancelled]);
      if (!(await getBrowserWindow())) break;
    }
    await finalizeRun(run, state);
  } catch (error) {
    if (state) {
      await updateState({ ...state, isRunning: false, paused: true }, t('errorLog', error.message), 'error');
    } else {
      console.error(error);
    }
  } finally {
    if (state) await chrome.alarms.clear(RECOVERY_ALARM).catch(() => {});
    activeRun = null;
    if (run.midnightPending) await startSearching('midnight');
  }
}

function saveStopped(state) {
  return updateState(
    { ...state, isRunning: false, stopped: true, currentSearch: state.finished, currentQuery: '' },
    t('stoppedLog', state.finished, state.totalSearches)
  );
}

function stopSearching() {
  if (activeRun) {
    activeRun.stop();
    return;
  }
  pendingStop ??= stopStoredSession().finally(() => { pendingStop = null; });
  return pendingStop;
}

async function stopStoredSession() {
  await startupCleanup;
  const { searchState } = await chrome.storage.local.get('searchState');
  if (searchState?.isRunning) {
    await saveStopped(searchState);
    await chrome.alarms.clear(RECOVERY_ALARM);
  }
}

chrome.runtime.onStartup.addListener(() => startSearching('startup'));
chrome.runtime.onInstalled.addListener(() => startSearching('startup'));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.autoStart?.newValue === true) startSearching('enabled');
});
chrome.windows.onCreated.addListener(window => {
  if (window.type === 'normal' && !window.incognito) startSearching('startup');
});
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === RECOVERY_ALARM) startSearching('recovery');
  if (alarm.name === MIDNIGHT_ALARM) {
    scheduleMidnight();
    startSearching('midnight');
  }
});

chrome.alarms.get(MIDNIGHT_ALARM).then(alarm => {
  if (!alarm) scheduleMidnight();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'start') {
    startSearching('manual');
  } else if (msg.action === 'stop') {
    stopSearching();
  } else {
    return;
  }
  sendResponse({ ok: true });
});
