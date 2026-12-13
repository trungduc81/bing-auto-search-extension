
const SEARCH_TOPICS = [
  "best programming languages to learn",
  "how to improve productivity at work",
  "healthy breakfast recipes easy",
  "latest technology trends",
  "how to learn machine learning",
  "best movies to watch this year",
  "climate change solutions",
  "tips for better sleep",
  "javascript tutorial for beginners",
  "best laptop for students",
  "how to save money effectively",
  "world history interesting facts",
  "travel destinations in Asia",
  "how to start a small business",
  "artificial intelligence applications",
  "best books to read",
  "home workout exercises",
  "photography tips for beginners",
  "electric vehicles comparison",
  "online learning platforms",
  "mental health awareness tips",
  "best coffee brewing methods",
  "space exploration discoveries",
  "sustainable living ideas",
  "data science career path",
  "cooking tips and tricks",
  "digital marketing strategies",
  "meditation benefits research",
  "renewable energy sources",
  "smartphone comparison review",
  "cybersecurity best practices",
  "remote work productivity tips",
  "healthy snack ideas",
  "web development frameworks",
  "personal finance management",
  "indoor gardening for beginners",
  "cloud computing services",
  "yoga poses for flexibility",
  "vintage car restoration",
  "creative writing prompts",
  "blockchain technology explained",
  "nutrition myths debunked",
  "best hiking trails near me",
  "time management techniques",
  "mobile app development guide",
  "pet care essential tips",
  "interior design trends",
  "music production software",
  "environmental conservation",
  "stock market investing basics",
  "diy home improvement projects",
  "science experiments at home",
  "language learning techniques",
  "best video games this year",
  "natural remedies for headaches",
  "podcast recommendations",
  "graphic design principles",
  "fitness nutrition guide",
  "robotics engineering basics",
  "virtual reality applications"
];

const RECOVERY_ALARM = 'resume-search';
let activeRun = null;
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));

async function updateState(state, message, type = 'info') {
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

function getRandomQuery() {
  const topic = SEARCH_TOPICS[Math.floor(Math.random() * SEARCH_TOPICS.length)];
  const variations = ['', ' 2024', ' 2025', ' tips', ' guide', ' review', ' how to', ' best'];
  const variation = variations[Math.floor(Math.random() * variations.length)];
  return topic + variation;
}

function randomDelay(minMs, maxMs = minMs) {
  return new Promise(resolve => {
    const delay = Math.floor(Math.random() * (maxMs - minMs)) + minMs;
    setTimeout(resolve, delay);
  });
}

function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    const listener = (id, info) => {
      if (id === tabId && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, 15000);
  });
}

async function getBrowserWindow() {
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  return windows.find(window => !window.incognito);
}

async function scrollResults(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: 'scroll' });
  } catch (e) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          window.scrollBy({ top: Math.random() * 500 + 300, behavior: 'smooth' });
          setTimeout(() => {
            window.scrollBy({ top: -(Math.random() * 200 + 50), behavior: 'smooth' });
          }, 1500);
        }
      });
    } catch (e2) {}
  }
}

async function startSearching(source, config) {
  if (activeRun) return;
  const run = { stopped: false };
  const cancelled = new Promise(resolve => {
    run.stop = () => {
      run.stopped = true;
      resolve();
    };
  });
  activeRun = run;

  let state;
  let tabId;
  try {
    const data = await chrome.storage.local.get(['searchState', 'searchConfig', 'autoStart']);
    const day = new Date().toDateString();
    const previous = data.searchState?.day === day ? data.searchState : null;
    const resume = previous?.isRunning || previous?.paused;
    const manual = source === 'manual';

    if (!manual) {
      if (source === 'recovery' && !previous?.isRunning) {
        await chrome.alarms.clear(RECOVERY_ALARM);
        return;
      }
      if (data.autoStart === false) {
        if (previous?.isRunning) {
          await chrome.alarms.clear(RECOVERY_ALARM);
          await updateState({ ...previous, isRunning: false, paused: true }, t('previousPaused'));
        }
        return;
      }
      if (previous && !resume) return;
    }

    let browserWindow = await getBrowserWindow();
    if (!browserWindow) {
      if (source === 'recovery') await chrome.alarms.clear(RECOVERY_ALARM);
      return;
    }

    const settings = manual ? config : resume ? previous : data.searchConfig;
    const { totalSearches = 33, delayBetween = 15 } = settings || {};
    const finished = previous?.finished ?? 0;
    if (manual && finished >= totalSearches) return;
    state = { day, totalSearches, delayBetween, finished, isRunning: true };
    const startMessage = previous
      ? t('resumeLog', finished, totalSearches)
      : t(manual ? 'startLog' : 'autoLog', totalSearches);
    await updateState(state, startMessage);

    await chrome.alarms.create(RECOVERY_ALARM, { periodInMinutes: 1 });
    while (!run.stopped && state.finished < totalSearches && new Date().toDateString() === day) {
      const query = getRandomQuery();
      const currentSearch = state.finished + 1;
      const progress = { ...state, currentSearch, currentQuery: query };
      await updateState({
        ...progress,
        statusMessage: t('searching', currentSearch, totalSearches)
      });
      if (run.stopped) break;

      const searchUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}&form=QBLH`;
      const tab = await chrome.tabs.create({ windowId: browserWindow.id, url: searchUrl, active: false });
      tabId = tab.id;
      if (run.stopped) break;
      await Promise.race([waitForTabLoad(tabId), cancelled]);
      if (run.stopped) break;
      await Promise.race([randomDelay(1500, 3000), cancelled]);
      if (run.stopped) break;

      await updateState({ ...progress, statusMessage: t('reading') });
      await Promise.race([scrollResults(tabId), cancelled]);
      if (run.stopped) break;
      await Promise.race([randomDelay(2000, 4000), cancelled]);
      if (run.stopped) break;

      try {
        await chrome.tabs.remove(tabId);
      } catch {
        if (!(await getBrowserWindow())) break;
      }
      tabId = null;
      if (run.stopped || new Date().toDateString() !== day) break;
      state.finished = currentSearch;
      const log = `[${currentSearch}/${totalSearches}] "${query}"`;

      if (currentSearch === totalSearches) {
        await updateState(
          { ...state, isRunning: false, completed: true },
          [t('completed', totalSearches), log],
          'success'
        );
        return;
      } else {
        const min = Math.max(5, delayBetween - 5);
        const seconds = Math.floor(Math.random() * (delayBetween + 5 - min)) + min;
        await updateState({ ...state, currentSearch, currentQuery: query, statusMessage: t('waiting', seconds) }, log, 'success');
        await Promise.race([randomDelay(seconds * 1000), cancelled]);
        browserWindow = await getBrowserWindow();
        if (!browserWindow) break;
      }
    }

    state.isRunning = false;
    if (new Date().toDateString() !== day) {
      await updateState(state);
      await chrome.action.setBadgeText({ text: '' });
    } else if (run.stopped) {
      await saveStopped(state);
    } else {
      await updateState({ ...state, paused: true }, t('pausedLog', state.finished, totalSearches));
    }
  } catch (error) {
    if (state) {
      const paused = !run.stopped && !(await getBrowserWindow());
      await updateState({ ...state, isRunning: false, stopped: run.stopped, paused, error: !paused && !run.stopped }, t('errorLog', error.message), 'error');
    } else {
      console.error(error);
    }
  } finally {
    if (tabId != null) await chrome.tabs.remove(tabId).catch(() => {});
    if (state) await chrome.alarms.clear(RECOVERY_ALARM).catch(() => {});
    activeRun = null;
  }
}

function saveStopped(state) {
  return updateState(
    { ...state, isRunning: false, stopped: true, currentSearch: state.finished, currentQuery: '' },
    t('stoppedLog', state.finished, state.totalSearches)
  );
}

async function stopSearching() {
  if (activeRun) {
    activeRun.stop();
    return;
  }
  const { searchState } = await chrome.storage.local.get('searchState');
  if (searchState?.isRunning) {
    await saveStopped(searchState);
    await chrome.alarms.clear(RECOVERY_ALARM);
  }
}

chrome.runtime.onStartup.addListener(() => startSearching('startup'));
chrome.runtime.onInstalled.addListener(() => startSearching('startup'));
chrome.windows.onCreated.addListener(window => {
  if (window.type === 'normal' && !window.incognito) startSearching('startup');
});
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === RECOVERY_ALARM) startSearching('recovery');
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'start') {
    startSearching('manual', msg.config);
  } else if (msg.action === 'stop') {
    stopSearching();
  } else {
    return;
  }
  sendResponse({ ok: true });
});
