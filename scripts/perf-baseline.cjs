// Run after build:web. JSON on stdout, human summary on stderr.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { createBodyStore, defaultProfile, draftFor } = require('../src/store/body');
const { recordSet, finishTraining, emptyTraining } = require('../src/training/model');

async function fixture() {
  const map = new Map();
  const storage = {
    getItem: async (k) => map.get(k) ?? null,
    getAllKeys: async () => [...map.keys()],
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null]),
    setItem: async (k, v) => map.set(k, v),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
  };
  const get = createBodyStore(storage).getState;
  await get().hydrate();
  const ids = [];
  for (let i = 0; i < 5; i++) {
    if (i) assert.ok(await get().beginMember());
    const profile = {
      ...defaultProfile(),
      start: '2025-01-01',
      name: '样本' + i,
      age: 30,
      gender: 'female',
      height: 165,
      weight: 60,
    };
    get().patch({ draft: draftFor(profile) });
    get().activate(profile);
    await get().retry();
    ids.push(get().activeId);
    const day = profile.start;
    const log = finishTraining(recordSet(profile, emptyTraining, day, 8, 0), day, '适中').logs[day];
    assert.ok(log);
    const logs = {};
    for (let d = 0; d < 365; d++) logs[new Date(Date.UTC(2025, 0, 1 + d)).toISOString().slice(0, 10)] = log;
    get().patch({ training: { ...emptyTraining, logs } });
    await get().retry();
    assert.equal(get().unsaved, false);
  }
  return { storage, ids, entries: [...map] };
}
module.exports = { fixture };

function stats(prefix, values) {
  const sorted = [...values].sort((a, b) => a - b);
  return Object.fromEntries(
    [
      ['P50', 0.5],
      ['P95', 0.95],
      ['Max', 1],
    ].map(([key, q]) => [prefix + key, sorted[Math.ceil(sorted.length * q) - 1]]),
  );
}
async function measure(browser, url) {
  const { entries } = await fixture();
  const welcome = [],
    cold = [],
    paint = [];
  let p;
  for (let i = 0; i < 20; i++) {
    const populated = i % 2;
    p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(6000);
    if (populated) {
      // Seed before navigation so fixture generation and writes are outside the timed load.
      await p.route(
        url + '/seed',
        (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
        { times: 1 },
      );
      await p.goto(url + '/seed');
      await p.evaluate((rows) => rows.forEach(([k, v]) => localStorage.setItem(k, v)), entries);
      await p.unrouteAll();
    }
    await p.goto(url, { waitUntil: 'commit' });
    const target = populated
      ? p.getByRole('tab', { name: '今日', exact: true })
      : p.getByRole('button', { name: '先看示例', exact: true });
    const ready = await target.evaluate(
      (el) =>
        new Promise((resolve) => {
          function check() {
            if (el.offsetWidth && !el.disabled && el.getAttribute('aria-disabled') !== 'true')
              resolve(Math.round(performance.now()));
            else requestAnimationFrame(check);
          }
          requestAnimationFrame(check);
        }),
    );
    (populated ? cold : welcome).push(ready);
    if (!populated) {
      await p.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length);
      paint.push(await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime));
    }
    if (i < 19) await p.close();
  }
  const nodes = () => p.evaluate(() => document.querySelectorAll('*').length);
  const before = await nodes();
  const tab = (name) => p.getByRole('tab', { name, exact: true });
  const switches = [];
  await p.evaluate(() => {
    window.times = [];
    document.addEventListener(
      'click',
      (event) => {
        const el = event.target.closest('[role=tab]');
        if (!el) return;
        const start = performance.now();
        function frame() {
          if (el.getAttribute('aria-selected') === 'true')
            window.times.push(+(performance.now() - start).toFixed(1));
          else if (performance.now() - start < 3000) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      },
      true,
    );
  });
  for (let i = 0; i < 20; i++) {
    for (const name of ['训练', '饮食', '身体', '我的', '今日']) {
      await tab(name).click();
      await p.waitForFunction((n) => window.times.length > n, switches.length);
      switches.push(await p.evaluate(() => window.times.at(-1)));
    }
  }
  const after = await nodes();
  await tab('我的').click();
  const click = (text) => p.getByText(text, { exact: true }).first().click();
  await click('编辑档案');
  for (let i = 0; i < 4; i++) await click('下一步');
  const field = p.getByLabel('过敏和忌口', { exact: true });
  await field.focus();
  await p.waitForTimeout(500);
  await field.evaluate((el) => {
    window.frames = [];
    window.writes = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      if (this === localStorage) window.writes++;
      return set.apply(this, args);
    };
    el.addEventListener(
      'input',
      () => {
        const start = performance.now();
        requestAnimationFrame(() => window.frames.push(+(performance.now() - start).toFixed(1)));
      },
      true,
    );
  });
  for (let i = 0; i < 30; i++) await p.keyboard.insertText('甲');
  await p.waitForFunction(() => window.frames.length === 30);
  await p.waitForTimeout(1000);
  const { frames, writes } = await p.evaluate(() => ({ frames: window.frames, writes: window.writes }));
  const summary = {
    firstContentfulPaintMs: stats('f', paint).fP50,
    welcomeReadyMs: stats('w', welcome).wP50,
    coldStartMs: stats('c', cold).cP50,
    ...stats('inputFrame', frames),
    storageWrites: writes,
    ...stats('tabSwitch', switches),
    ...stats('warmTabSwitch', switches.slice(5)),
    domElementsBefore: before,
    domElementsAfter: after,
  };
  console.log(
    JSON.stringify({
      browser: browser.version(),
      summary,
      paint,
      welcome,
      cold,
      firstLap: switches.slice(0, 5),
    }),
  );
  console.error(
    Object.entries(summary)
      .map(([k, v]) => k.padEnd(26) + v)
      .join('\n'),
  );
}
async function main() {
  const { values } = require('node:util').parseArgs({ options: { port: { type: 'string' } } });
  if (values.port !== undefined) process.env.BODY_WEB_PORT = values.port;
  const { webServer, use } = require('../playwright.config.cjs');
  const { chromium } = require('@playwright/test');
  const server = require('node:child_process').spawn(
    'python',
    ['-u', ...webServer.command.split(' ').slice(1)],
    { cwd: require('node:path').resolve(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.once('exit', () => reject(Error('Cannot start web server')));
      server.stdout.once('data', resolve);
    });
    browser = await chromium.launch({ channel: use.channel, headless: true });
    await measure(browser, use.baseURL);
  } finally {
    server.kill();
    await browser?.close();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
