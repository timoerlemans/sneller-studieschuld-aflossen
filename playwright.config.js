import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './browsertest',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:8124', locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'iphone', use: devices['iPhone 13'] },
  ],
  webServer: {
    command: 'python3 -m http.server --bind 127.0.0.1 --directory site 8124',
    url: 'http://127.0.0.1:8124',
    stderr: 'ignore',
    reuseExistingServer: !process.env.CI,
  },
});
