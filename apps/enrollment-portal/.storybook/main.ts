import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/angular-vite';

const config: StorybookConfig = {
    core: { disableTelemetry: true },
    stories: [
        '../src/**/*.stories.ts',
        '../../../libs/angular/admin/*/src/**/*.stories.ts',
    ],
    addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
    framework: {
        name: '@storybook/angular-vite',
        options: {
            tsconfig: fileURLToPath(
                new URL('./tsconfig.storybook.json', import.meta.url)
            ),
        },
    },
    staticDirs: [
        '../src/assets',
        {
            from: '../../../libs/angular/header/src/lib/assets',
            to: '/assets/header',
        },
    ],
};

export default config;
