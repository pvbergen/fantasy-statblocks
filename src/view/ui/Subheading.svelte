<script lang="ts">
    import type { Item, Monster } from "index";
    import { Notice } from "obsidian";
    import type { SubHeadingItem } from "src/layouts/layout.types";
    import { stringify } from "../../util/util";
    import { getSourceVariable } from "./source";
    import TextContent from "./TextContent.svelte";

    export let source: Monster | Item;
    export let item: SubHeadingItem;
    const sourceVariable = getSourceVariable();
    const subheading: string[] = [];

    for (let property of item.properties) {
        if (property in source) {
            subheading.push(`${stringify(source[property], 0, ", ", false)}`);
        }
    }
    let text = subheading.join(item.separator);

    if (item.callback) {
        const frame = document.body.createEl("iframe");
        try {
            const funct = (frame.contentWindow as any).Function;
            const func = new funct(sourceVariable, item.callback);
            const result = func.call(undefined, source);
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
