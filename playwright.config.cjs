const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  testMatch: '*.spec.cjs',
  outputDir: '.expo/playwright',
  use: {
    baseURL: 'http://127.0.0.1:18084',
    channel: process.env.BODY_BROWSER || 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'python -m http.server 18084 --bind 127.0.0.1 --directory web-build',
    url: 'http://127.0.0.1:18084',
    reuseExistingServer: false,
    stderr: 'ignore',
  },
});
