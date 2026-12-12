import type StatBlockPlugin from "src/main";
import { getContext as gC, setContext as sC } from "svelte";
import type { Writable } from "svelte/store";
import type { Layout } from "src/layouts/layout.types";
import type { ThemeMode } from "src/layouts/layout.css";
import type { Monster } from "index";
import type { RenderOptions } from "src/view/statblock";
import type { StatblockLayouts } from "src/view/store";

/**
 * Options for editing layouts that another plugin stores itself (see
 * `api.editLayout`).
 */
export interface EditLayoutOptions {
    /** Layouts that layout blocks can nest. FS's layouts by default. */
    layouts?: StatblockLayouts;
    /** Entries the previewer can find, e.g. items. The bestiary by default. */
    previewEntries?: () => Partial<Monster>[];
    /** Placeholder of the previewer's search ("Find a creature"). */
    previewPlaceholder?: string;
    /** How the previewer renders (names in layout code, CSS classes, store). */
    render?: Omit<RenderOptions, "layout" | "layouts" | "section">;
}

interface LayoutEditorContext {
    layout: Writable<Layout>;
    plugin: StatBlockPlugin;
    previewed: string | null;
    mode: Writable<ThemeMode>;
    options: EditLayoutOptions;
}

export function getContext<K extends keyof LayoutEditorContext>(key: K) {
    return gC<LayoutEditorContext[K]>(key);
}
export function setContext<K extends keyof LayoutEditorContext>(
    key: K,
    value: LayoutEditorContext[K]
) {
    return sC(key, value);
}
