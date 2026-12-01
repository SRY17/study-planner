import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorker } from '../server/worker.mjs';

test('account snapshots are isolated and stale saves cannot overwrite them', async () => {
  const entries = new Map();
  const BUCKET = {
    async get(key) { return entries.get(key); },
    async put(key, value, { onlyIf }) {
      const previous = entries.get(key);
      if (previous ? onlyIf.get('If-Match') !== '"' + previous.etag + '"'
        : onlyIf.get('If-None-Match') !== '*') return null;
      const entry = { etag: createHash('md5').update(value).digest('hex'), json: async () => JSON.parse(value) };
      entries.set(key, entry);
      return entry;
    },
  };
  const worker = createWorker({});
  const origin = 'https://study.example';
  const state = { tasks: [], courses: [], theme: 'light' };
  function call(account, update, callerOrigin = origin) {
    const headers = { Origin: callerOrigin };
    if (account) headers['oai-authenticated-user-id'] = account;
    return worker.fetch(new Request(origin + '/api/planner', update
      ? { method: 'PUT', headers, body: JSON.stringify(update) }
      : { headers }), { BUCKET });
  }
  assert.equal((await call(null)).status, 401);
  assert.equal((await call('other', { account: 'owner', revision: null, state })).status, 403);
  assert.equal((await call('owner', { account: 'owner', revision: null, state }, 'https://elsewhere.example')).status, 403);
  const saved = await call('owner', { account: 'owner', revision: null, state });
  assert.equal(saved.status, 200);
  const { revision } = await saved.json();
  assert.equal((await call('owner', { account: 'owner', revision: null, state })).status, 409);
  const changed = { ...state, theme: 'dark' };
  assert.equal((await call('owner', { account: 'owner', revision, state: changed })).status, 200);
  assert.equal((await call('owner', { account: 'owner', revision, state })).status, 409);
  assert.deepEqual((await (await call('owner')).json()).state, changed);
  assert.equal((await (await call('other')).json()).state, null);
});
