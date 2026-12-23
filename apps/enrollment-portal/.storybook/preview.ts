import { applicationConfig } from '@storybook/angular-vite';
import { provideRouter } from '@angular/router';
import { provideMarkdown } from 'ngx-markdown';
import type { Preview } from '@storybook/angular-vite';

const preview: Preview = {
    decorators: [
        applicationConfig({
            providers: [provideRouter([]), provideMarkdown()],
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
