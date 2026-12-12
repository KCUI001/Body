const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  testMatch: '*.spec.cjs',
  outputDir: '.expo/playwright',
  use: {
    baseURL: 'http://127.0.0.1:18080',
    channel: process.env.BODY_BROWSER || 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'python desktop.py --no-browser',
    url: 'http://127.0.0.1:18080',
    reuseExistingServer: true,
  },
});
