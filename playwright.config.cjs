const { defineConfig } = require('@playwright/test');
const raw = process.env.BODY_WEB_PORT;
const port = /^\d+$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 65535 ? Number(raw) : 18084;
const baseURL = `http://127.0.0.1:${port}`;
module.exports = defineConfig({
  testDir: './tests',
  testMatch: '*.spec.cjs',
  outputDir: '.expo/playwright',
  use: {
    baseURL,
    channel: process.env.BODY_BROWSER || 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `python -m http.server ${port} --bind 127.0.0.1 --directory web-build`,
    url: baseURL,
    reuseExistingServer: false,
    stderr: 'ignore',
  },
});
