import { useMDXComponents as getThemeComponents } from 'nextra-theme-docs';
import { Shot } from './components/Shot';
import { Portal } from './components/Portal';
import { Clip } from './components/Clip';

const themeComponents = getThemeComponents();

// `Shot`, `Clip` and `Portal` are registered globally so every MDX page can use
// `<Shot slug="..." />` (screenshot placeholder), `<Clip slug="..." />` (looping demo video) and
// `<Portal path="/admin/...">…</Portal>` (link to the live portal) without
// a per-file import.
export function useMDXComponents(components) {
    return {
        ...themeComponents,
        Shot,
        Clip,
        Portal,
        ...components,
    };
}
