import fastCopy from "fast-copy";
import type { Monster } from "index";
import type { Workspace } from "obsidian";
import { Bestiary } from "src/bestiary/bestiary";
import type { Layout } from "src/layouts/layout.types";

/**
 * Where a renderer looks up what it renders by name (code block
 * `creature`/`monster`) and what that `extends`. The bestiary by default;
 * other plugins can render entries of their own (e.g. items) with
 * `api.render(…, { store })`.
 */
export interface StatblockStore {
    /** The entry with this name as defined (not merged), or undefined. */
    get(name: string): Partial<Monster> | undefined;
    /**
     * Calls back with an entry when it is added or changed, so rendered
     * blocks that show it (or extend it) update. Returns a function that
     * stops it.
     */
    onChange?(callback: (entry: Partial<Monster>) => void): () => void;
}

/**
 * Layouts a renderer can use: for the `layout`/`statblock` key, for nested
 * layout blocks and as the default. FS's layouts by default; other plugins
 * can pass layouts they store themselves.
 */
export interface StatblockLayouts {
    all(): Layout[];
    default(): Layout;
}

export function bestiaryStore(workspace: Workspace): StatblockStore {
    return {
        get: (name) => Bestiary.get(name),
        onChange: (callback) => {
            const ref = workspace.on(
                "fantasy-statblocks:bestiary:creature-added",
                (creature) => callback(creature)
            );
            return () => workspace.offref(ref);
        }
    };
}

function extendedNames(entry: Partial<Monster>): string[] {
    if (
        !("extends" in entry) ||
        !(Array.isArray(entry.extends) || typeof entry.extends == "string")
    )
        return [];
    return [entry.extends].flat().filter((name) => name);
}

/**
 * The entry followed by everything it extends, nearest first, as defined
 * (copies, not merged). Same order as `Bestiary.getExtensions`.
 */
export function getExtensions(
    store: StatblockStore,
    entry: Partial<Monster>,
    extended: Set<string> = new Set()
): Partial<Monster>[] {
    const extensions: Partial<Monster>[] = [fastCopy(entry)];
    for (const name of extendedNames(entry)) {
        if (extended.has(name)) {
            console.info(
                "Circular extend dependency detected in " + [...extended]
            );
            continue;
        }
        if (entry.name) extended.add(entry.name);
        const parent = store.get(name);
        if (!parent) continue;
        extensions.push(...getExtensions(store, parent, extended));
    }
    return extensions;
}

/** Names of the entry and of everything it extends. */
export function getExtensionNames(
    store: StatblockStore,
    entry: Partial<Monster>,
    extended: Set<string> = new Set()
): string[] {
    const names: string[] = entry.name ? [entry.name] : [];
    for (const name of extendedNames(entry)) {
        if (extended.has(name)) continue;
        if (entry.name) extended.add(entry.name);
        const parent = store.get(name);
        // Watch names that aren't defined yet as well.
        if (!parent) {
            names.push(name);
            continue;
        }
        names.push(...getExtensionNames(store, parent, extended));
    }
    return names;
}
