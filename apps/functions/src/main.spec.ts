import * as functions from './main';

describe('deployed functions', () => {
    it.each(Object.entries(functions))(
        '%s takes the global options',
        (_name, { __endpoint }) => {
            expect(__endpoint).toMatchObject({
                maxInstances: 1,
                availableMemoryMb: 512,
            });
        }
    );
});
