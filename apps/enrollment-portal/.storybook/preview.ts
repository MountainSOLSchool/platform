import { applicationConfig } from '@storybook/angular-vite';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideMarkdown } from 'ngx-markdown';
import type { Preview } from '@storybook/angular-vite';

const preview: Preview = {
    decorators: [
        applicationConfig({
            providers: [
                provideAnimations(),
                provideRouter([]),
                provideMarkdown(),
            ],
        }),
    ],
    parameters: {
        layout: 'padded',
        a11y: {
            test: 'error',
        },
    },
};

export default preview;
