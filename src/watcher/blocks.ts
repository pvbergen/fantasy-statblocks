/** What a note defines: monsters in `statblock`, items in `itemblock`. */
export type BlockKind = "monster" | "item";

/** Frontmatter key and codeblock language of each kind. */
export const BLOCK_NAMES: Record<BlockKind, "statblock" | "itemblock"> = {
    monster: "statblock",
    item: "itemblock"
};

/** A block a note defines, in its frontmatter or in a codeblock. */
export interface FileBlock {
    kind: BlockKind;
    mode: "frontmatter" | "inline";
}
