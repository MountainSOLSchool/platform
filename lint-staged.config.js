module.exports = {
    // Everything at once: it takes seconds, and a change can break other files.
    '{apps,libs,tools}/**/*.{ts,tsx,html}': () => 'npm run typecheck',
    '{apps,libs,tools}/**/*.{js,ts,jsx,tsx,json}': [
        (files) => `nx format:write --files=${files.join(',')}`,
        (files) => `nx affected:lint --files=${files.join(',')}`,
    ],
};
