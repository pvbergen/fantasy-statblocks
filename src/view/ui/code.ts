import { getContext } from "svelte";

/** Context key of the names set by Statblock.svelte. */
export const SOURCE_NAMES = "statblock-source-names";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * Names under which code in layouts (callbacks, conditions, JavaScript
 * blocks, dice parsers) sees the rendered object: always `monster`, plus
 * names other plugins give when rendering (e.g. `item` for items).
 */
export function sourceNames(extra: string[] = []): string[] {
    const names = ["monster"];
    for (const name of extra) {
        if (IDENTIFIER.test(name) && !names.includes(name)) names.push(name);
    }
    return names;
}

/** The names of the rendered block. Call during component initialisation. */
export function getSourceNames(): string[] {
    return getContext<string[]>(SOURCE_NAMES) ?? ["monster"];
}

/** The rendered object once per name, as arguments for the names. */
export function sourceArgs<T>(names: string[], source: T): T[] {
    return names.map(() => source);
}
