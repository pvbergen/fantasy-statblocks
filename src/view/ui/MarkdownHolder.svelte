<script lang="ts">
    import { getSourceStore, getSourceVariable } from "./source";
    import { MarkdownRenderer, Notice } from "obsidian";
    import type { Layout, MarkdownableItem } from "src/layouts/layout.types";
    import type StatBlockPlugin from "src/main";

    import { getContext } from "svelte";
    import type StatBlockRenderer from "../statblock";
    import type { Item, Monster } from "index";
    import { Linkifier } from "src/parser/linkify";
    import { parseForDice } from "src/parser/dice-parsing";
    import { stringify } from "src/util/util";

    export let property: string;

    property =
        typeof property === "string"
            ? Linkifier.stringifyLinks(property)
            : property;

    const context = getContext<string>("context");
    const renderer = getContext<StatBlockRenderer>("renderer");
    let item = getContext<MarkdownableItem>("item");
    let canDice = getContext<boolean>("dice");

    let parseDice = item.dice;
    const store = getSourceStore();
    const sourceVariable = getSourceVariable();
    let source = $store;
    store.subscribe((m) => (source = m));
    let plugin = getContext<StatBlockPlugin>("plugin");
    let layout = getContext<Layout>("layout");

    let split: Array<{ text: string; original?: string } | string> = [property];
    if (canDice && parseDice) {
        if (
            item.diceProperty &&
            item.diceProperty in source &&
            typeof source[item.diceProperty] == "string"
        ) {
            split = [{ text: source[item.diceProperty] as string }];
        } else {
            const parsed = parseForDice(
                layout,
                stringify(property),
                source,
                sourceVariable
            );
            if (Array.isArray(parsed)) {
                split = parsed;
            } else {
                split = [parsed];
            }
        }
    }
    if (canDice && item.diceCallback) {
        try {
            const frame = document.body.createEl("iframe");
            const funct = (frame.contentWindow as any).Function;
            const func = new funct(sourceVariable, "property", item.diceCallback);
            const parsed = func.call(undefined, source, property) ?? property;
            document.body.removeChild(frame);
            if (Array.isArray(parsed)) {
                split = parsed;
            } else {
                split = [parsed];
            }
        } catch (e) {
            new Notice(
                `There was an error executing the provided dice callback for [${item.properties.join(
                    ", "
                )}]\n\n${(e as Error).message}`
            );
            console.error(e);
        }
    }

    property = "";

    for (const dice of split) {
        if (canDice && typeof dice == "object") {
            let diceString;
            let diceText = plugin.getRollerString(dice.text);
            if (dice.original) {
                diceString = `${dice.original} (\`dice: ${diceText}\`)`;
            } else {
                diceString = `\`dice: ${diceText}\``;
            }
            property += diceString;
        } else {
            property += dice;
        }
    }

    const markdown = (node: HTMLElement) => {
        if (property === "-") {
            property = "\\-";
        }
        MarkdownRenderer.render(plugin.app, property, node, context, renderer);
    };
</script>

<div class="statblock-markdown" use:markdown />

<style>
    .statblock-markdown {
        display: inline;
    }
    .statblock-markdown :global(p) {
        display: inline;
    }
    .statblock-markdown :global(p ~ p) {
        display: inline-block;
    }
</style>
