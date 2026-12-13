const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function worker(outcomes = [], finished = 0) {
  const day = new Date().toDateString();
  const local = { searchState: { day, finished, totalSearches: 33 } };
  const session = {};
  const queries = [];
  const tabs = new Map();
  const event = { addListener() {} };
  let hasWindow = true;
  let nextId = 0;
  const storage = data => ({
    async get() { return structuredClone(data); },
    async set(values) { Object.assign(data, structuredClone(values)); },
    async remove(key) { delete data[key]; }
  });
  const chrome = {
    runtime: { onStartup: event, onInstalled: { addListener(fn) { this.fire = fn; } }, onMessage: event },
    i18n: { getMessage: key => key },
    action: { async setBadgeText() {} },
    alarms: { onAlarm: event, async get() {}, async create() {}, async clear() {} },
    storage: { local: storage(local), session: storage(session), onChanged: event },
    windows: { onCreated: event, async getAll() { return hasWindow ? [{ id: 1 }] : []; } },
    tabs: {
      async create({ url }) {
        const tab = { id: ++nextId, url, status: 'complete' };
        tabs.set(tab.id, tab);
        return tab;
      },
      async get(id) {
        if (!tabs.has(id)) throw new Error('Tab closed');
        return tabs.get(id);
      },
      async remove(id) { tabs.delete(id); },
      async sendMessage(id, message) {
        if (message.action === 'scroll') return { ok: true };
        queries.push(message.query);
        const outcome = outcomes.shift();
        if (outcome === 'close') hasWindow = false;
        if (outcome instanceof Error) throw outcome;
        if (outcome) return { ok: false, code: outcome, error: outcome };
        const url = new URL('/search', tabs.get(id).url);
        url.searchParams.set('q', message.query);
        tabs.get(id).url = url.href;
        return { ok: true };
      }
    }
  };
  const load = file => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  const context = vm.createContext({ chrome, importScripts: load, console, structuredClone, URL, setTimeout, clearTimeout });
  load('background.js');
  context.randomDelay = async () => {};
  return { context, queries, local, session, tabs };
}

test('a transient failure retries twice, then skips without incrementing progress', async () => {
  const { context, local, session, tabs, queries } = worker([
    new Error('Receiving end does not exist'), 'missingBox', 'pageTimeout', null
  ], 32);
  await context.startSearching('manual');
  assert.equal(queries.length, 4);
  assert.deepEqual(queries.slice(0, 3), Array(3).fill(queries[0]));
  assert.notEqual(queries[3], queries[0]);
  assert.deepEqual(local.searchState.usedQueries, [queries[0], queries[3]]);
  assert.equal(local.searchState.finished, 33);
  assert.equal(local.searchState.completed, true);
  assert.equal(local.searchState.consecutiveFailures, 0);
  assert.equal(local.searchLogs.filter(log => log.text === 'retryLog').length, 2);
  assert.equal(local.searchLogs.filter(log => log.text === 'skipLog').length, 1);
  assert.equal(tabs.size, 0);
  assert.deepEqual(session, {});
});

test('a success breaks the failure streak and manual resume keeps the query history', async () => {
  const fail = 'submitFailed';
  const { context, local, queries } = worker([fail, fail, null, fail, fail, fail], 31);
  await context.startSearching('manual');
  assert.equal(local.searchState.error, true);
  assert.equal(local.searchState.isRunning, false);
  assert.equal(local.searchState.finished, 32);
  assert.equal(queries.length, 6);
  await context.startSearching('startup');
  assert.equal(queries.length, 6);
  await context.startSearching('manual');
  assert.equal(local.searchState.finished, 33);
  assert.equal(new Set(queries).size, 7);
  assert.deepEqual(local.searchState.usedQueries, queries);
});

test('closing the last window pauses without using retries or losing progress', async () => {
  const { context, local, queries, session, tabs } = worker(['close'], 12);
  await context.startSearching('manual');
  assert.equal(local.searchState.paused, true);
  assert.equal(local.searchState.finished, 12);
  assert.equal(local.searchState.consecutiveFailures, 0);
  assert.equal(queries.length, 1);
  assert.equal(tabs.size, 0);
  assert.deepEqual(session, {});
});

test('fresh install and startup stay idle, then explicit enable allows a run', async () => {
  const { context, local, queries } = worker();
  delete local.searchState;
  await context.chrome.runtime.onInstalled.fire({ reason: 'install' });
  await context.startSearching('startup');
  await context.startSearching('midnight');
  assert.equal(queries.length, 0);
  local.autoStart = true;
  await context.startSearching('enabled');
  await context.startSearching('manual');
  assert.equal(queries.length, 33);
  assert.equal(new Set(queries).size, 33);
});

test('reloading an unpacked extension respects an already activated profile', async () => {
  const { context, local, queries } = worker([], 32);
  local.autoStart = true;
  local.searchState.isRunning = true;
  await context.chrome.runtime.onInstalled.fire({ reason: 'install' });
  assert.equal(queries.length, 1);
  assert.equal(local.searchState.finished, 33);
});

test('concurrent writes keep every log and repeated Stop is idempotent', async () => {
  const { context, local } = worker([], 10);
  const state = { ...local.searchState, isRunning: true };
  const labels = Array.from({ length: 10 }, (_, i) => String(i));
  await Promise.all(labels.map(label => context.updateState(state, label)));
  await Promise.all([context.stopSearching(), context.stopSearching(), context.stopSearching()]);
  assert.deepEqual(local.searchLogs.map(log => log.text), ['stoppedLog', ...labels.reverse()]);
  assert.equal(local.searchState.finished, 10);
});

test('midnight during startup cannot mark the new day as stopped', async () => {
  const { context, local, queries } = worker([], 32);
  local.autoStart = true;
  const startup = context.startSearching('startup');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  context.Date = class extends Date {
    constructor() { super(tomorrow); }
  };
  await context.startSearching('midnight');
  await startup;
  assert.equal(local.searchState.day, tomorrow.toDateString());
  assert.equal(local.searchState.completed, true);
  assert.equal(queries.length, 33);
  assert.equal(local.searchLogs.some(log => log.text === 'stoppedLog'), false);
});

test('recovery closes the orphan and continues from the last completed search', async () => {
  const { context, local, session, tabs, queries } = worker([], 32);
  local.autoStart = true;
  Object.assign(local.searchState, { isRunning: true, usedQueries: ['earlier query'] });
  session.searchTabId = 42;
  tabs.set(42, {});
  await context.startSearching('recovery');
  assert.equal(queries.length, 1);
  assert.deepEqual(local.searchState.usedQueries, ['earlier query', ...queries]);
  assert.equal(local.searchState.finished, 33);
  assert.equal(tabs.size, 0);
  assert.deepEqual(session, {});
});

test('the third failed search never saves a running state with an error', async () => {
  const { context, local } = worker(Array(3).fill('submitFailed'));
  const writes = [];
  const storage = context.chrome.storage.local;
  const save = storage.set;
  storage.set = async changes => {
    if (changes.searchState?.error) writes.push(changes.searchState);
    await save(changes);
  };
  await context.startSearching('manual');
  assert.equal(local.searchState.error, true);
  assert.ok(writes.length > 0);
  assert.ok(writes.every(state => state.isRunning === false));
});
