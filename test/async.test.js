import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../src/sleep.js';
import { withTimeout, TimeoutError } from '../src/withTimeout.js';
import { retry } from '../src/retry.js';
import { fetchJson, HttpError } from '../src/fetchJson.js';
import { mapLimit } from '../src/mapLimit.js';

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url) => {
    calls.push(String(url));
    const { status = 200, body } = responses.shift();
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { impl, calls };
}

test('sleep ждёт и отменяется через AbortSignal', async () => {
  const start = Date.now();
  await sleep(30);
  assert.ok(Date.now() - start >= 25);
  const controller = new AbortController();
  const pending = sleep(1000, controller.signal);
  controller.abort(new Error('отмена'));
  await assert.rejects(pending, /отмена/);
});

test('withTimeout пропускает быстрый ответ и обрывает медленный', async () => {
  assert.equal(await withTimeout(Promise.resolve(42), 50), 42);
  await assert.rejects(withTimeout(sleep(200), 20), TimeoutError);
});

test('retry повторяет до успеха и не повторяет, если shouldRetry вернул false', async () => {
  let calls = 0;
  const value = await retry(async () => {
    calls += 1;
    if (calls < 3) throw new Error('сбой');
    return 'ok';
  }, { attempts: 3, delay: 1 });
  assert.equal(value, 'ok');
  assert.equal(calls, 3);
  let once = 0;
  await assert.rejects(
    retry(async () => { once += 1; throw new HttpError(404, null); }, { delay: 1, shouldRetry: (e) => e.status >= 500 }),
    HttpError,
  );
  assert.equal(once, 1);
});

test('fetchJson собирает query, разбирает JSON и бросает HttpError', async () => {
  const { impl, calls } = fakeFetch([{ body: { items: [1] } }, { status: 404, body: { message: 'нет' } }]);
  const data = await fetchJson('https://api.example.com/books', { fetchImpl: impl, params: { q: 'дюна', page: 2, empty: '' } });
  assert.deepEqual(data, { items: [1] });
  assert.equal(calls[0], 'https://api.example.com/books?q=%D0%B4%D1%8E%D0%BD%D0%B0&page=2');
  const error = await fetchJson('https://api.example.com/books/9', { fetchImpl: impl }).catch((e) => e);
  assert.ok(error instanceof HttpError);
  assert.equal(error.status, 404);
  assert.deepEqual(error.body, { message: 'нет' });
});

test('mapLimit сохраняет порядок и держит не больше limit задач одновременно', async () => {
  let active = 0;
  let peak = 0;
  const result = await mapLimit([30, 10, 20, 5, 15], 2, async (ms, index) => {
    active += 1;
    peak = Math.max(peak, active);
    await sleep(ms);
    active -= 1;
    return index * 10;
  });
  assert.deepEqual(result, [0, 10, 20, 30, 40]);
  assert.equal(peak, 2);
  await assert.rejects(mapLimit([1], 0, async () => 1), RangeError);
});
