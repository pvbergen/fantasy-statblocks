import { nanoid } from "src/util/util";
import type { DefaultLayout, StatblockItem } from "../layout.types";

/**
 * Builds "Weapon (dagger), uncommon" from `type` (the 5e category: weapon,
 * armor, potion, ring, rod, scroll, staff, wand, wondrous item), `subtype`
 * and `rarity`.
 */
const ITEM_SUBHEADING = `const parts = [];
if (item.type) {
  const type = String(item.type);
  let category = type.charAt(0).toUpperCase() + type.slice(1);
  if (item.subtype) category += " (" + item.subtype + ")";
  parts.push(category);
} else if (item.subtype) {
  parts.push(String(item.subtype));
}
if (item.rarity) parts.push(String(item.rarity));
return parts.join(", ");`;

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
                properties: ["name", "type", "subtype", "rarity"],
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
                        properties: ["type", "subtype", "rarity"],
                        conditioned: true,
                        separator: ", ",
                        // "Weapon (dagger), uncommon": the 5e category,
                        // capitalised, with the subtype in brackets.
                        callback: ITEM_SUBHEADING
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
