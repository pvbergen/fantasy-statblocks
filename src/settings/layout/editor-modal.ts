import fastCopy from "fast-copy";
import type StatBlockPlugin from "src/main";
import FantasyStatblockModal from "src/modal/modal";
import type { Layout } from "src/layouts/layout.types";
import LayoutEditor from "./LayoutEditor.svelte";
import type { EditLayoutOptions } from "./context";

/**
 * Edits a copy of a layout that another plugin stores itself (see
 * `api.editLayout`). `saved` tells whether the user saved it.
 */
export class EditLayoutModal extends FantasyStatblockModal {
    editor?: LayoutEditor;
    layout: Layout;
    saved = false;
    constructor(
        plugin: StatBlockPlugin,
        layout: Layout,
        public options: EditLayoutOptions & { title?: string } = {}
    ) {
        super(plugin);
        this.layout = fastCopy(layout);
        this.modalEl.addClasses(["mod-sidebar-layout", "mod-settings"]);
        this.contentEl.addClass("vertical-tabs-container");
    }
    onOpen() {
        this.titleEl.createSpan({ text: this.options.title ?? "Edit Layout" });
        this.editor = new LayoutEditor({
            target: this.contentEl,
            props: {
                layout: this.layout,
                plugin: this.plugin,
                options: this.options
            }
        });
        this.editor.$on("saved", () => {
            this.saved = true;
            this.close();
        });
        this.editor.$on("cancel", () => this.close());
    }
    onClose() {
        this.editor?.$destroy();
    }
}
