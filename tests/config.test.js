const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  DAILY_TARGET, SEARCH_TOPICS, VARIATIONS, shuffle, getRandomQuery, randomInterval, shouldRetry
} = require('../config.js');

test('shuffle swaps from the end without mutating its input', () => {
  const input = Object.freeze(['a', 'b', 'c', 'd']);
  assert.deepEqual(shuffle(input, () => 0), ['b', 'c', 'd', 'a']);
  assert.deepEqual(shuffle(input, () => 0.99), input);
  assert.deepEqual(shuffle([]), []);
  assert.deepEqual(shuffle(['only']), ['only']);
});

test('randomInterval rounds both endpoints and the midpoint', () => {
  for (const [min, max] of [[60, 180], [10, 20], [5, 5]]) {
    assert.equal(randomInterval(min, max, () => 0), min);
    assert.equal(randomInterval(min, max, () => 0.99999), max);
    const samples = [0.2, 0.8];
    assert.equal(randomInterval(min, max, () => samples.pop()), (min + max) / 2);
  }
});

test('year suffixes follow the current calendar year, including after rollover', () => {
  const state = { remainingTopics: ['example'] };
  const year = new Date().getFullYear();
  assert.equal(getRandomQuery(state, () => 0.99).query, 'example ' + (year - 1));
  for (const y of [year, year + 1]) {
    assert.equal(getRandomQuery(state, () => 0.8, y).query, 'example ' + y);
    assert.equal(getRandomQuery(state, () => 0.99, y).query, 'example ' + (y - 1));
  }
  assert.deepEqual(state.remainingTopics, ['example']);
});

test('a serialized session visits every topic once before reshuffling', () => {
  assert.equal(DAILY_TARGET, 33);
  assert.ok(SEARCH_TOPICS.length >= DAILY_TARGET);
  let state = { usedQueries: [] };
  for (let i = 0; i < SEARCH_TOPICS.length; i++) {
    const { query, remainingTopics } = getRandomQuery(state, () => 0);
    assert.equal(remainingTopics.length, SEARCH_TOPICS.length - i - 1);
    state = JSON.parse(JSON.stringify({ usedQueries: [...state.usedQueries, query], remainingTopics }));
  }
  assert.deepEqual(new Set(state.usedQueries), new Set(SEARCH_TOPICS));
  const next = getRandomQuery(state, () => 0);
  assert.ok(!state.usedQueries.includes(next.query));
  assert.equal(next.remainingTopics.length, SEARCH_TOPICS.length - 1);
});

test('used queries cannot repeat even with a constant random source or missing topic queue', () => {
  const usedQueries = [];
  const count = SEARCH_TOPICS.length * (VARIATIONS.length + 2);
  for (let i = 0; i < count; i++) {
    const { query } = getRandomQuery({ usedQueries }, () => 0);
    assert.ok(!usedQueries.includes(query));
    usedQueries.push(query);
  }
  assert.throws(() => getRandomQuery({ usedQueries }), /No unused/);
});

test('only transient failures get two retries after the initial attempt', () => {
  for (const error of [
    new Error('Could not establish connection. Receiving end does not exist.'),
    new Error('The message channel closed before a response was received'),
    new Error('The message port closed before a response was received.'),
    { code: 'missingBox', message: 'Không tìm thấy ô tìm kiếm' },
    { code: 'pageTimeout', message: 'Timed out' }
  ]) {
    assert.equal(shouldRetry(error, 0), true);
    assert.equal(shouldRetry(error, 1), true);
    assert.equal(shouldRetry(error, 2), false);
    assert.equal(shouldRetry(error, 3), false);
  }
  for (const reason of ['submitFailed', 'No tab with id: 42', 'unknown']) {
    assert.equal(shouldRetry(new Error(reason)), false);
  }
});
