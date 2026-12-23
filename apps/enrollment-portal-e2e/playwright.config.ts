import { defineConfig, devices } from '@playwright/test';

/**
 * Runs the same specs against either backend, picked by `E2E_TARGET`:
 *
 * - `emulator` (default) — PR check: the Angular app on a local dev server in
 *   emulator mode, callables on the local Firebase emulator. Boots the app via
 *   the `webServer` block. Pair with `firebase emulators:exec`.
 * - `dev` — post-merge gate: the deployed portal on dev Hosting
 *   (mountain-sol-platform-dev.web.app), callables on the deployed dev project.
 *   No `webServer`; baseURL points at the deployed site. Seed runs against the
 *   real dev Firestore/Auth via the Admin SDK (see seed-admin.ts).
 */
const target = process.env['E2E_TARGET'] ?? 'emulator';

const DEFAULT_DEV_URL = 'https://mountain-sol-platform-dev.web.app';

const baseURL =
    process.env['E2E_BASE_URL'] ??
    (target === 'dev' ? DEFAULT_DEV_URL : 'http://localhost:4200');

/** CI runs the two groups at once. Without one, everything runs. */
const NEW_ENROLLMENT = '**/new-enrollment-*.spec.ts';
const GROUPS: Record<string, { testMatch?: string; testIgnore?: string }> = {
    'new enrollment': { testMatch: NEW_ENROLLMENT },
    'everything else': { testIgnore: NEW_ENROLLMENT },
};
const group = process.env['E2E_GROUP'];
if (group && !GROUPS[group]) throw new Error(`No such E2E_GROUP: ${group}`);

export default defineConfig({
    testDir: './src/e2e',
    // Against deployed dev, run the core enrollment paths: the basic $0 flow
    // plus the Braintree-sandbox paid flow. The full variation matrix stays on
    // the emulator PR job (the regex excludes enrollment-variations.spec.ts).
    testMatch:
        target === 'dev' ? /enrollment(-payment)?\.spec\.ts$/ : '**/*.spec.ts',
    ...(group && GROUPS[group]),
    globalSetup: './src/global-setup.ts',
    globalTeardown: './src/global-teardown.ts',
    outputDir: './test-results',
    // Deployed-dev callables can cold-start past the emulator's budget,
    // especially on the first request after a deploy.
    timeout: target === 'dev' ? 120_000 : 90_000,
    expect: { timeout: target === 'dev' ? 20_000 : 15_000 },
    workers: 1,
    fullyParallel: false,
    retries: process.env['CI'] ? 1 : 0,
    reporter: process.env['CI']
        ? [
              ['html', { open: 'never', outputFolder: 'playwright-report' }],
              ['list'],
          ]
        : 'list',
    use: {
        baseURL,
        trace: 'on-first-retry',
        video: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    // Local dev server is only needed in emulator mode; in dev mode the portal
    // is already deployed to Hosting.
    ...(target === 'emulator' && {
        webServer: {
            command: 'npx nx run enrollment-portal:serve:emulator',
            url: baseURL,
            cwd: '../..',
            timeout: 180_000,
            reuseExistingServer: !process.env['CI'],
            stdout: 'pipe',
            stderr: 'pipe',
        },
    }),
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
