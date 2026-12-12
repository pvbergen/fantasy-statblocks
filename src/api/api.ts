import fastCopy from "fast-copy";
import type { Monster, StatblockParameters } from "index";
import { Component, MarkdownRenderer, type Menu } from "obsidian";
import type { HomebrewCreature } from "obsidian-overload";
import { Bestiary } from "src/bestiary/bestiary";
import type { Layout } from "src/layouts/layout.types";
import type StatBlockPlugin from "src/main";
import { LinkStringifier } from "src/parser/stringifier";
import type { EditLayoutOptions } from "src/settings/layout/context";
import { EditLayoutModal } from "src/settings/layout/editor-modal";
import StatBlockRenderer, { type RenderOptions } from "src/view/statblock";
import type { StatblockLayouts, StatblockStore } from "src/view/store";

export type {
    EditLayoutOptions,
    RenderOptions,
    StatblockLayouts,
    StatblockStore
};

declare global {
    interface Window {
        FantasyStatblocks: API;
    }
}

declare module "obsidian" {
    interface Workspace {
        on(name: "fantasy-statblocks:loaded", callback: () => void): EventRef;
        on(
            name: "fantasy-statblocks:bestiary:resolved",
            callback: () => void
        ): EventRef;
        on(
            name: "fantasy-statblocks:bestiary:updated",
            callback: () => void
        ): EventRef;
    }
}
/**
 * A rendered statblock, as handed to other plugins.
 *
 * Rendered blocks carry `data-statblock-block` (layout block id) and
 * `data-statblock-block-type`; trait entries also carry `data-statblock-trait`
 * (index in the rendered trait list).
 */
export interface StatblockRenderContext {
    /** What is rendered: "monster", or what the rendering plugin passed. */
    kind: string;
    /** Name of the rendered creature. */
    name: string;
    /** The fully built creature, as rendered. */
    source: Partial<Monster>;
    /** Layout used to render it. */
    layout: Layout;
    /** Path of the note that contains the rendered block. */
    sourcePath: string;
    /** Parameters given in the code block (e.g. `creature`, `layout`). */
    params: Partial<StatblockParameters>;
    /** Element the block is rendered into. Stays the same across re-renders. */
    containerEl: HTMLElement;
    /**
     * Re-renders with changed keys without saving (`undefined` deletes a
     * key); `null` shows it as defined again. `changes` apply to the
     * creature as defined (e.g. in the bestiary), `paramChanges` to the
     * code block's parameters.
     */
    preview: (
        changes: Record<string, unknown> | null,
        paramChanges?: Record<string, unknown> | null
    ) => Promise<void>;
    /**
     * Lines of the code block in the note at `sourcePath` (`lineStart` is
     * the opening fence, `lineEnd` the closing one), or null if unknown.
     * Ask when needed: the lines move when the note changes.
     */
    getSection: () => { lineStart: number; lineEnd: number } | null;
    /**
     * Shows layout blocks without data as placeholders (elements with the
     * class `statblock-empty`), e.g. so an editor can offer them.
     */
    setShowEmpty: (show: boolean) => void;
}

export type StatblockMenuCallback = (
    menu: Menu,
    context: StatblockRenderContext
) => void;

/**
 * Called when a statblock is rendered. May return a function that is
 * called when it is removed again.
 */
export type StatblockRenderCallback = (
    context: StatblockRenderContext
) => void | (() => void);

export class API {
    /**
     * Version of the API for plugins that build on Fantasy Statblocks
     * (render context, menu items, onRender, renderStatblock, editLayout,
     * layout styles). Raised when it changes incompatibly.
     */
    readonly pluginApiVersion = 1;
    #plugin: StatBlockPlugin;
    #menuCallbacks: Set<StatblockMenuCallback> = new Set();
    #renderCallbacks: Set<StatblockRenderCallback> = new Set();
    /** Rendered blocks and the cleanups of render callbacks per block. */
    #rendered: Map<
        StatblockRenderContext,
        Map<StatblockRenderCallback, () => void>
    > = new Map();
    constructor(plugin: StatBlockPlugin) {
        this.#plugin = plugin;
    }

    getVersion(): {
        major: number;
        minor: number;
        patch: number;
    } {
        return this.#plugin.settings.version;
    }

    /**
     * Get the fully defined plugin bestiary.
     *
     * @returns {Map<string, Monster>}
     */
    getBestiary() {
        return Bestiary.getBestiary();
    }

    /**
     * Get a list of bestiary creatures.
     *
     * @returns {Monster[]}
     */
    getBestiaryCreatures(): Monster[] {
        return Bestiary.getBestiaryCreatures();
    }

    /**
     * Get a list of bestiary names.
     *
     * @returns {string[]}
     */
    getBestiaryNames(): string[] {
        return Bestiary.getBestiaryNames();
    }

    /**
     * Returns true if the bestiary contains the creature.
     *
     * @param {string} name
     * @returns {boolean}
     */
    hasCreature(name: string): boolean {
        return Bestiary.hasCreature(name);
    }

    /**
     * Retrieve a fully defined creature out of the bestiary, resolving all extensions.
     *
     * @param {string} name Name of the creautre to retrieve.
     * @returns {Partial<Monster> | null} The creature from the bestiary, or null if not present.
     */
    getCreatureFromBestiary(name: string): Partial<Monster> | null {
        return Bestiary.getCreatureFromBestiarySync(name);
    }
    /**
     * Retrieve a fully defined creature out of the bestiary, resolving all extensions.
     *
     * @param {string} name Name of the creautre to retrieve.
     * @returns {Partial<Monster> | null} The creature from the bestiary, or null if not present.
     */
    async getCreature(name: string): Promise<Partial<Monster> | null> {
        return await Bestiary.getCreatureFromBestiary(name);
    }

    /**
     * Gets an array of monsters sorted by the specified field.
     *
     * @param {string} field - The field by which monsters should be sorted.
     * @returns {Array<Monster>} - An array of monsters sorted by the specified field.
     */
    getSortedBy(field: string): Array<Monster> {
        return Bestiary.getSortedBy(field);
    }
    /**
     * Registers a callback to be invoked when monsters are sorted by the specified field.
     *
     * @param {string} field - The field by which monsters are sorted.
     * @param {(values: Array<Monster>) => void} cb - The callback function to be invoked when sorting occurs.
     * @returns {() => void} - A function that can be used to unregister the callback.
     */
    onSortedBy(
        field: string,
        cb: (values: Array<Monster>) => void
    ): () => void {
        return Bestiary.onSortedBy(field, cb);
    }
    /**
     * Registers a custom sorter function for sorting monsters by the specified field.
     *
     * @param {string} field - The field by which monsters should be sorted.
     * @param {(a: Monster, b: Monster) => number} compareFn - The comparison function used for sorting.
     */
    registerSorter(
        field: string,
        compareFn: (a: Monster, b: Monster) => number
    ) {
        return Bestiary.registerSorter(field, compareFn);
    }

    /**
     * Gets an array of indices.
     *
     * @returns {Array<string>} - An array of indices.
     */
    getIndices() {
        return Bestiary.getIndices();
    }
    /**
     * Gets the index map for the specified field.
     *
     * @param {string} field - The field for which the index map is retrieved.
     * @returns {Map<string, Set<string>>} - The index map for the specified field.
     */
    getIndex(field: string): Map<string, Set<string>> {
        return Bestiary.getIndex(field);
    }
    /**
     * Registers an index for the specified field.
     *
     * @param {string} field - The field for which the index is registered.
     */
    registerIndex(field: string) {
        return Bestiary.registerIndex(field);
    }
    /**
     * Registers a callback to be invoked when the specified index is updated.
     *
     * @param {string} index - The index for which the callback is registered.
     * @param {() => void} callback - The callback function to be invoked when the index is updated.
     * @returns {() => void} - A function that can be used to unregister the callback.
     */
    onIndexUpdated(index: string, callback: () => void): () => void {
        return Bestiary.onIndexUpdated(index, callback);
    }

    isResolved(): boolean {
        return Bestiary.isResolved();
    }
    onResolved(callback: () => void) {
        return Bestiary.onResolved(callback);
    }
    onUpdated(callback: () => void) {
        return Bestiary.onUpdated(callback);
    }

    render(
        creature: HomebrewCreature,
        el: HTMLElement,
        display?: string
    ): Component {
        const monster: Monster = Object.assign<
            Partial<Monster>,
            HomebrewCreature
        >(
            {},
            fastCopy(this.getCreatureFromBestiary(creature.name ?? "") ?? {}),
            //@ts-ignore
            fastCopy(creature)
        ) as Monster;
        if (!monster) return new Component();
        if (display) {
            monster.name = display;
        }
        return new StatBlockRenderer({
            container: el,
            monster,
            plugin: this.#plugin,
            context: "STATBLOCK_RENDERER"
        });
    }

    /**
     * Renders a statblock into `el`, like a `statblock` code block, e.g.
     * for a code block of another plugin. Pass the code block's `params`
     * (`creature`/`monster` are looked up in `options.store`, the bestiary
     * by default) or a `source` to render as it is. Add the returned
     * component as a child (e.g. `ctx.addChild`) so it is unloaded with the
     * note.
     */
    renderStatblock(
        el: HTMLElement,
        input:
            | { params: Partial<StatblockParameters> }
            | { source: Partial<Monster> },
        options: RenderOptions & { sourcePath?: string } = {}
    ): StatBlockRenderer {
        const { sourcePath, ...rest } = options;
        return new StatBlockRenderer({
            ...rest,
            container: el,
            plugin: this.#plugin,
            context: sourcePath,
            ...("params" in input
                ? { params: input.params }
                : { monster: input.source as Monster })
        });
    }

    /**
     * Opens the layout editor for a layout that another plugin stores
     * itself. Resolves to the edited layout when saved, or null when
     * cancelled. The layout passed in is not changed.
     */
    editLayout(
        layout: Layout,
        options: EditLayoutOptions & { title?: string } = {}
    ): Promise<Layout | null> {
        return new Promise((resolve) => {
            const modal = new EditLayoutModal(this.#plugin, layout, options);
            const onClose = modal.onClose.bind(modal);
            modal.onClose = () => {
                onClose();
                resolve(modal.saved ? modal.layout : null);
            };
            modal.open();
        });
    }

    /**
     * Adds (or updates) the CSS of a layout's appearance settings, for
     * layouts that another plugin stores. FS's own layouts have it already.
     */
    setLayoutStyles(layout: Layout) {
        this.#plugin.manager.addStyleSheet(layout);
    }

    /** Removes the CSS added with `setLayoutStyles`. */
    removeLayoutStyles(id: string) {
        this.#plugin.manager.removeStyleSheet(id);
    }

    /** All of FS's layouts (built-in and custom). */
    getLayouts(): Layout[] {
        return this.#plugin.manager.getAllLayouts();
    }

    /**
     * Path of the note a bestiary creature was parsed from, or null if it
     * doesn't come from a note (SRD, imported into settings).
     */
    getCreaturePath(name: string): string | null {
        const creature = Bestiary.get(name) as
            | (Partial<Monster> & { path?: string })
            | undefined;
        return creature?.path ?? null;
    }

    /**
     * The creature followed by everything it extends, nearest first
     * (`[creature, parent, grandparent, …]`), as defined (not merged).
     */
    getExtensions(creature: Partial<Monster>): Partial<Monster>[] {
        return Bestiary.getExtensions(creature, new Set());
    }

    /**
     * Add items to the ⋮ menu of every rendered statblock.
     *
     * @returns A function that removes the callback again.
     */
    registerMenuItems(callback: StatblockMenuCallback): () => void {
        this.#menuCallbacks.add(callback);
        return () => this.#menuCallbacks.delete(callback);
    }

    /** @internal Called by the statblock menu. */
    addRegisteredMenuItems(menu: Menu, context: StatblockRenderContext) {
        for (const callback of this.#menuCallbacks) {
            try {
                callback(menu, context);
            } catch (e) {
                console.error("Fantasy Statblocks: menu callback failed", e);
            }
        }
    }

    /**
     * Get notified when a statblock is rendered, including the ones already
     * rendered when registering. The callback may return a function that is
     * called when the block is removed.
     *
     * @returns A function that removes the callback (and runs its cleanups).
     */
    onRender(callback: StatblockRenderCallback): () => void {
        this.#renderCallbacks.add(callback);
        for (const [context, cleanups] of this.#rendered) {
            this.#runRenderCallback(callback, context, cleanups);
        }
        return () => {
            this.#renderCallbacks.delete(callback);
            for (const cleanups of this.#rendered.values()) {
                cleanups.get(callback)?.();
                cleanups.delete(callback);
            }
        };
    }

    #runRenderCallback(
        callback: StatblockRenderCallback,
        context: StatblockRenderContext,
        cleanups: Map<StatblockRenderCallback, () => void>
    ) {
        try {
            const cleanup = callback(context);
            if (typeof cleanup == "function") cleanups.set(callback, cleanup);
        } catch (e) {
            console.error("Fantasy Statblocks: render callback failed", e);
        }
    }

    /** @internal Called when a block is rendered; returns its removal handler. */
    notifyRendered(context: StatblockRenderContext): () => void {
        const cleanups = new Map<StatblockRenderCallback, () => void>();
        this.#rendered.set(context, cleanups);
        for (const callback of this.#renderCallbacks) {
            this.#runRenderCallback(callback, context, cleanups);
        }
        return () => {
            this.#rendered.delete(context);
            for (const cleanup of cleanups.values()) {
                try {
                    cleanup();
                } catch (e) {
                    console.error(
                        "Fantasy Statblocks: render cleanup failed",
                        e
                    );
                }
            }
        };
    }

    //Links
    isStatblockLink(link: string): boolean {
        return LinkStringifier.isStatblockLink(link);
    }
    parseStatblockLink(link: string): string {
        return LinkStringifier.stringifyLinks(link);
    }
    /**
     * Replaces any already transformed links back into their original link type.
     * @param source
     * @returns {string} The corrected string.
     */
    stringifyLinks(source: string): string {
        return LinkStringifier.stringifyLinks(source);
    }
    /**
     * This method can be used to replace any markdown or wikilinks in a source, so that it
     * can safely be transformed into YAML.
     *
     * @param {string} source The string to be transformed.
     * @returns {string} A transformed source, with links replaced.
     */
    transformLinks(source: string): string {
        return LinkStringifier.transformSource(source);
    }

    /**
     * Renders markdown string to an HTML element using Obsidian's Markdown renderer.
     * @param markdown — The markdown source code
     * @param el — The element to append to
     * @param sourcePath — The normalized path of this markdown file, used to resolve relative internal links
     * @param component — A parent component to manage the lifecycle of the rendered child components.
     */
    renderMarkdown(
        markdown: string,
        el: HTMLElement,
        sourcePath = "",
        component = this.#plugin
    ): void {
        MarkdownRenderer.render(
            this.#plugin.app,
            markdown,
            el,
            sourcePath,
            component
        );
    }
}
