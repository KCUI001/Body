const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('../scripts/perf-baseline.cjs');
const { createLocalStore, validateMember } = require('../src/store/local');

test('Web port applies to server and browser, invalid ports fall back', (t) => {
  const path = require.resolve('../playwright.config.cjs');
  const previous = process.env.BODY_WEB_PORT;
  function set(value) {
    delete require.cache[path];
    if (value === undefined) delete process.env.BODY_WEB_PORT;
    else process.env.BODY_WEB_PORT = value;
  }
  t.after(() => set(previous));
  for (const raw of [undefined, '', '0', '-1', '65536', '12x', '1.2', '18110', '65535', '1']) {
    set(raw);
    const port = ['18110', '65535', '1'].includes(raw) ? raw : 18084;
    const { use, webServer } = require(path);
    assert.equal(use.baseURL, 'http://127.0.0.1:' + port);
    assert.equal(webServer.url, use.baseURL);
    assert.equal(
      webServer.command,
      'python -m http.server ' + port + ' --bind 127.0.0.1 --directory web-build',
    );
  }
});
test('five fictional v3 members round-trip 365 sessions each', async () => {
  const { storage, ids } = await fixture();
  assert.equal(new Set(ids).size, 5);
  for (const id of ids) {
    const snapshot = await createLocalStore(storage, { id }).read();
    validateMember(snapshot);
    const dates = Object.keys(snapshot.data.training.logs);
    assert.equal(dates.length, 365);
    assert.equal(new Set(dates.map((d) => d.slice(0, 7))).size, 12);
  }
});
