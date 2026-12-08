import { nanoid } from "src/util/util";
import type { DefaultLayout, StatblockItem } from "../layout.types";

/**
 * Item in the style of the 5e magic items: name, then "Wondrous item, rare"
 * in italics, then the item's properties and its description.
 */
export const Itemblock5e: StatblockItem[] = [
    {
        type: "inline",
        id: nanoid(),
        properties: [],
        hasRule: true,
        nested: [
            {
                type: "group",
                id: nanoid(),
                properties: ["name", "type", "rarity"],
                nested: [
                    {
                        type: "heading",
                        id: nanoid(),
                        properties: ["name"],
                        conditioned: true,
                        size: 1
                    },
                    {
                        type: "subheading",
                        id: nanoid(),
                        properties: ["type", "rarity"],
                        conditioned: true,
                        separator: ", "
                    }
                ],
                conditioned: true
            },
            {
                type: "image",
                id: nanoid(),
                properties: ["image"]
            }
        ]
    },
    {
        type: "group",
        id: nanoid(),
        properties: ["attunement", "prerequisite", "cost", "weight"],
        hasRule: true,
        conditioned: true,
        nested: [
            {
                type: "property",
                id: nanoid(),
                properties: ["attunement"],
                display: "Attunement",
                conditioned: true,
                // `attunement: 1` or `true` means "requires attunement";
                // text says by whom ("by a wizard").
                callback:
                    'const a = item.attunement; if (a === true || a === 1 || a === "1" || a === "true") return "required"; if (!a || a === "0" || a === "false") return "no"; return String(a);'
            },
            {
                type: "property",
                id: nanoid(),
                properties: ["prerequisite"],
                display: "Prerequisite",
                conditioned: true
            },
            {
                type: "property",
                id: nanoid(),
                properties: ["cost"],
                display: "Cost",
                conditioned: true
            },
            {
                type: "property",
                id: nanoid(),
                properties: ["weight"],
                display: "Weight",
                conditioned: true
            }
        ]
    },
    {
        type: "text",
        id: nanoid(),
        properties: ["desc"],
        conditioned: true,
        text: null as unknown as string
    },
    {
        type: "traits",
        id: nanoid(),
        properties: ["traits"],
        conditioned: true,
        dice: true
    }
];

export const LayoutItem5e: DefaultLayout = {
    blocks: Itemblock5e,
    id: "basic-5e-item-layout",
    name: "Basic 5e Item Layout",
    edited: false,
    version: 1
};
