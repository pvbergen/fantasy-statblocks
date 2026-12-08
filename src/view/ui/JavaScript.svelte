<script lang="ts">
    import { getSourceStore, getSourceVariable } from "./source";
    import type { Monster, Item } from "index";
    import { Notice } from "obsidian";
    import type { JavaScriptItem } from "src/layouts/layout.types";
    import type StatBlockPlugin from "src/main";

    import { getContext } from "svelte";

    export let block: JavaScriptItem;

    const store = getSourceStore();
    const sourceVariable = getSourceVariable();
    let source = $store;
    store.subscribe((m) => (source = m));
    let plugin = getContext<StatBlockPlugin>("plugin");

    const render = (div: HTMLElement) => {
        if (block.code) {
            try {
                const func = new Function(sourceVariable, "property", block.code);
                const htmlElement = func.call(undefined, source, plugin);
                if (htmlElement instanceof HTMLElement) {
                    div.appendChild(htmlElement);
                }
            } catch (e) {
                console.error(e);
            }
        }
    };
</script>

<div class="statblock-javascript" use:render />

<style>
</style>
