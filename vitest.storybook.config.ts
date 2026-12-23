import { resolve } from 'node:path';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { storybookAngularVitest } from '@storybook/angular-vite/vitest';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import portal from './apps/enrollment-portal/project.json';

/**
 * Opens every story in a real browser. Each has to render without an error and
 * pass the accessibility checks set in `.storybook/preview.ts`.
 */
export default defineConfig({
    plugins: [
        // Stories look, and hide things, as they do in the portal.
        storybookAngularVitest({
            styles: portal.targets.build.options.styles,
        }),
        storybookTest({
            configDir: resolve(__dirname, 'apps/enrollment-portal/.storybook'),
        }),
    ],
    test: {
        name: 'storybook',
        browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
        },
    },
});
