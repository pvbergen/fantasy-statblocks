import type { Item, Monster } from "index";
import { getContext } from "svelte";
import type { Writable } from "svelte/store";

/**
 * Context key of the item store set by Statblock.svelte for itemblocks.
 *
 * Not "item": ColumnContainer stores the layout block it is rendering under
 * that key, which would shadow the item store in nested components.
 */
export const ITEM_STORE_CONTEXT = "item-store";

/**
 * Name of the variable that code in layouts (callbacks, conditions,
 * JavaScript blocks, dice parsers, subheading placeholders) uses to access
 * the rendered object: `monster` in statblocks (unchanged, so existing
 * layouts keep working), `item` in itemblocks.
 */
export type SourceVariable = "monster" | "item";

/** Must be called during component initialisation. */
export function getSourceVariable(): SourceVariable {
    return getContext("monster") ? "monster" : "item";
}

/** Must be called during component initialisation. */
export function getSourceStore(): Writable<Partial<Monster | Item>> {
    return (
        getContext<Writable<Partial<Monster>>>("monster") ??
        getContext<Writable<Partial<Item>>>(ITEM_STORE_CONTEXT)
    );
}
