<script lang="ts">
    import { getSourceNames, sourceArgs } from "./code";
    import type { Monster } from "index";
    import { Notice } from "obsidian";
    import type { SubHeadingItem } from "src/layouts/layout.types";
    import { stringify } from "../../util/util";
    import TextContent from "./TextContent.svelte";
    // Names of the rendered object in layout code.
    const names = getSourceNames();

    export let monster: Monster;
    export let item: SubHeadingItem;
    const subheading: string[] = [];

    for (let property of item.properties) {
        if (property in monster) {
            subheading.push(`${stringify(monster[property], 0, ", ", false)}`);
        }
    }
    let text = subheading.join(item.separator);

    // A callback builds the whole text, e.g. "Medium humanoid (elf)".
    if (item.callback) {
        const frame = document.body.createEl("iframe");
        try {
            const funct = (frame.contentWindow as any).Function;
            const func = new funct(...names, item.callback);
            const result = func.call(undefined, ...sourceArgs(names, monster));
            if (result != null) text = `${result}`;
        } catch (e) {
            new Notice(
                `There was an error executing the provided callback for the subheading [${item.properties.join(
                    ", "
                )}]\n\n${e instanceof Error ? e.message : e}`
            );
            console.error(e);
        } finally {
            frame.remove();
        }
    }
</script>

{#if text.length}
    <div class="subheading">
        <TextContent textToRender={text} />
    </div>
{/if}

<style>
    .subheading {
        font-weight: var(--active-subheading-font-weight);
        font-style: var(--active-subheading-font-style);
        font-size: var(--active-subheading-font-size);
        font-family: var(--active-subheading-font-family);
        color: var(--active-subheading-font-color);
        margin: 0;
    }
</style>
