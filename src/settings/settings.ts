import {
    App,
    normalizePath,
    Notice,
    PluginSettingTab,
    setIcon,
    Setting,
    TFolder
} from "obsidian";

import type StatBlockPlugin from "src/main";


import { ExpectedValue } from "@javalent/dice-roller";
import { FolderInputSuggest } from "@javalent/utilities";
import type { Monster } from "index";
import Importer from "src/importers/importer";
import { DICE_ROLLER_SOURCE } from "src/main";
import Items from "./items/Items.svelte";
import { EditItemModal, EditMonsterModal } from "./modal";
import Creatures from "./creatures/Creatures.svelte";
import { LayoutSettings } from "./layoutsettings";
import { Watcher } from "src/watcher/watcher";

export default class StatblockSettingTab extends PluginSettingTab {
    importer: Importer;
    results: Partial<Monster>[] = [];
    filter!: Setting;
    /** Lists of creatures and items, destroyed when rebuilt or the tab closes. */
    $creatures?: Creatures;
    $items?: Items;
    monsterLayoutSettings: LayoutSettings
    itemLayoutSettings: LayoutSettings
    constructor(app: App, private plugin: StatBlockPlugin) {
        super(app, plugin);
        this.importer = new Importer(this.plugin);
        this.monsterLayoutSettings = new LayoutSettings(plugin, "monster")
        this.itemLayoutSettings = new LayoutSettings(plugin, "item")
    }

    async display(): Promise<void> {
        try {
            let { containerEl } = this;

            containerEl.empty();

            containerEl.addClass("statblock-settings");

            containerEl.createEl("h2", { text: "Fantasy Statblocks Settings" });

            this.generateTopSettings(containerEl.createDiv());
            this.generateParseSettings(containerEl.createDiv());
            this.generateAdvancedSettings(containerEl.createDiv());

            this.monsterLayoutSettings.generateLayouts(containerEl.createDiv());

            this.generateImports(containerEl.createDiv());

            this.generateMonsters(containerEl.createDiv());

            this.itemLayoutSettings.generateLayouts(containerEl.createDiv());
            
            this.generateItems(containerEl.createDiv());

            const div = containerEl.createDiv("coffee");
            div.createEl("a", {
                href: "https://www.buymeacoffee.com/valentine195"
            }).createEl("img", {
                attr: {
                    src: "https://img.buymeacoffee.com/button-api/?text=Buy me a coffee&emoji=☕&slug=valentine195&button_colour=e3e7ef&font_colour=262626&font_family=Inter&outline_colour=262626&coffee_colour=ff0000"
                }
            });
        } catch (e) {
            console.error(e);
            new Notice(
                "There was an error displaying the settings tab for 5e Statblocks."
            );
        }
    }
    generateAdvancedSettings(container: HTMLDivElement) {
        container.empty();
        new Setting(container).setHeading().setName("Advanced Settings");

        new Setting(container)
            .setName("Try to Save Data Atomically")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "This will cause to plugin to save data to a temporary file before saving the actual data file in an attempt to prevent data loss."
                    });
                    e.createEl("br");
                    e.createSpan({
                        text: "This can cause issues sometimes when using sync services."
                    });
                    e.createEl("br");
                    const warning = e.createDiv();
                    setIcon(warning.createDiv(), "warning");
                    warning.createSpan({
                        attr: {
                            style: "color: var(--text-error)"
                        },
                        text: "This setting is currently disabled."
                    });
                })
            )
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.atomicWrite)
                    .onChange(async (v) => {
                        this.plugin.settings.atomicWrite = v;
                        await this.plugin.saveSettings();
                    })
            );
    }

    generateTopSettings(container: HTMLDivElement) {
        container.empty();
        new Setting(container).setHeading().setName("General Settings");
        /* new Setting(container)
            .setName("Enable Export to PNG")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: 'Add "Export to PNG" button by default. Use '
                    });
                    e.createEl("code", { text: "export: false" });
                    e.createSpan({
                        text: " to disable per-statblock."
                    });
                })
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t.setValue(this.plugin.settings.useDice).onChange(async (v) => {
                    this.plugin.settings.useDice = v;
                    await this.plugin.saveSettings();
                })
            ); */
        new Setting(container)
            .setName("Integrate Dice Roller")
            .setDesc(
                createFragment((e) => {
                    if (this.plugin.diceRollerInstalled) {
                        e.createSpan({
                            text: "Add Dice Roller dice to statblocks by default. Use "
                        });
                        e.createEl("code", { text: "dice: false" });
                        e.createSpan({
                            text: " to disable per-statblock."
                        });
                    } else {
                        e.createSpan({
                            text: "This setting is only usable with the Dice Roller plugin enabled."
                        });
                    }
                })
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t.setValue(this.plugin.settings.useDice).onChange(async (v) => {
                    this.plugin.settings.useDice = v;
                    await this.plugin.saveSettings();
                })
            );
        new Setting(container)
            .setName("Render Dice Rolls")
            .setDesc(
                createFragment((e) => {
                    if (this.plugin.diceRollerInstalled) {
                        e.createSpan({
                            text: "Roll graphical dice inside statblocks by default. Use "
                        });
                        e.createEl("code", { text: "render: false" });
                        e.createSpan({
                            text: " to disable per-statblock."
                        });
                    } else {
                        e.createSpan({
                            text: "This setting is only usable with the Dice Roller plugin enabled."
                        });
                    }
                })
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.renderDice)
                    .onChange(async (v) => {
                        this.plugin.settings.renderDice = v;
                        if (this.plugin.diceRollerInstalled) {
                            window.DiceRoller.registerSource(
                                DICE_ROLLER_SOURCE,
                                {
                                    showDice: true,
                                    shouldRender:
                                        this.plugin.settings.renderDice,
                                    showFormula: false,
                                    showParens: false,
                                    expectedValue: ExpectedValue.Average
                                }
                            );
                        }
                        await this.plugin.saveSettings();
                    })
            );
        new Setting(container)
            .setName("Try to Render Wikilinks")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "The plugin will attempt to detect wikilinks inside Statblocks."
                    });
                    e.createEl("br");
                    e.createEl("strong", {
                        text: "Please note: these links will not be added to the graph."
                    });
                })
            )
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.tryToRenderLinks)
                    .onChange(async (v) => {
                        this.plugin.settings.tryToRenderLinks = v;
                        await this.plugin.saveSettings();
                    })
            );
        new Setting(container)
            .setName("Enable 5e SRD")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Use the Dungeons & Dragons 5th Edition System Reference Document monsters."
                    });
                })
            )
            .addToggle((t) =>
                t
                    .setValue(!this.plugin.settings.disableSRD)
                    .onChange(async (v) => {
                        this.plugin.settings.disableSRD = !v;
                        await this.plugin.saveSettings();
                        this.plugin.app.workspace.trigger(
                            "fantasy-statblocks:srd-change",
                            v
                        );
                    })
            );
    }
    generateParseSettings(containerEl: HTMLDivElement) {
        containerEl.empty();
        const additionalContainer = containerEl.createDiv(
            "statblock-additional-container"
        );
        new Setting(additionalContainer).setHeading().setName("Note Parsing");
        new Setting(additionalContainer)
            .setName("Automatically Parse Frontmatter for Creatures")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "The plugin will watch the vault for creatures defined in note frontmatter."
                    });
                    e.createEl("br");
                    e.createEl("br");
                    e.createSpan({
                        text: `The "Parse Frontmatter for Creatures" command can also be used.`
                    });
                })
            )
            .addToggle((t) => {
                t.setValue(this.plugin.settings.autoParse).onChange(
                    async (v) => {
                        this.plugin.settings.autoParse = v;
                        if (v) {
                            Watcher.start();
                        }
                        await this.plugin.saveSettings();
                    }
                );
            });
        new Setting(additionalContainer)
            .setName("Enable Debug Messages")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Debug messages will be displayed by the file parser."
                    });
                })
            )
            .addToggle((t) =>
                t.setValue(this.plugin.settings.debug).onChange(async (v) => {
                    this.plugin.settings.debug = v;
                    Watcher.setDebug();
                    await this.plugin.saveSettings();
                })
            );
        let path: string;
        new Setting(additionalContainer)
            .setName("Bestiary Folder")
            .setDesc(
                "The plugin will only parse notes inside these folders and their children."
            )
            .addText(async (text) => {
                let folders = this.app.vault
                    .getAllLoadedFiles()
                    .filter(
                        (f) =>
                            f instanceof TFolder &&
                            !this.plugin.settings.paths.includes(f.path)
                    );

                text.setPlaceholder("/");
                const modal = new FolderInputSuggest(this.app, text, [
                    ...(folders as TFolder[])
                ]);

                modal.onSelect(async ({ item }) => {
                    path = normalizePath(item.path);
                    text.setValue(item.path);
                });

                text.inputEl.onblur = async () => {
                    const v = text.inputEl.value?.trim()
                        ? text.inputEl.value.trim()
                        : "/";
                    path = normalizePath(v);
                };
            })
            .addExtraButton((b) => {
                b.setIcon("plus-with-circle").onClick(async () => {
                    if (!path || !path.length) return;
                    this.plugin.settings.paths.push(normalizePath(path));
                    await this.plugin.saveSettings();
                    await Watcher.reparseVault();
                    await this.generateParseSettings(containerEl);
                });
            });

        const paths = additionalContainer.createDiv("additional");
        for (const path of this.plugin.settings.paths) {
            new Setting(paths).setName(path).addExtraButton((b) =>
                b.setIcon("trash").onClick(async () => {
                    this.plugin.settings.paths =
                        this.plugin.settings.paths.filter((p) => p != path);

                    await this.plugin.saveSettings();
                    await Watcher.reparseVault();
                    await this.generateParseSettings(containerEl);
                })
            );
        }
    }
    generateImports(containerEl: HTMLDivElement) {
        containerEl.empty();
        new Setting(containerEl)
            .setHeading()
            .setName("Import Homebrew Creatures");
        const importSettingsContainer = containerEl.createDiv(
            "statblock-additional-container"
        );

        new Setting(importSettingsContainer).setDesc(
            "Import creatures from creature files. Monsters are stored by name, so only the last creature by that name will be saved. This is destructive - any saved creature will be overwritten."
        );

        const importAdditional =
            importSettingsContainer.createDiv("additional");
        const importAppFile = new Setting(importAdditional)
            .setName("Import DnDAppFile")
            .setDesc("Only import content that you own.");
        const inputAppFile = createEl("input", {
            attr: {
                type: "file",
                name: "dndappfile",
                accept: ".xml",
                multiple: true
            }
        });

        inputAppFile.onchange = async () => {
            const { files } = inputAppFile;
            if (!files?.length) return;
            try {
                const { files } = inputAppFile;
                if (!files?.length) return;
                const monsters = await this.importer.import(files, "appfile");
                if (monsters && monsters.length) {
                    await this.plugin.saveMonsters(monsters);
                }
                this.display();
            } catch (e) {}
        };

        importAppFile.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import DnDAppFile Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputAppFile);
            b.onClick(() => inputAppFile.click());
        });

        const importImprovedInitiative = new Setting(importAdditional)
            .setName("Import Improved Initiative Data")
            .setDesc("Only import content that you own.");
        const inputImprovedInitiative = createEl("input", {
            attr: {
                type: "file",
                name: "improvedinitiative",
                accept: ".json",
                multiple: true
            }
        });

        inputImprovedInitiative.onchange = async () => {
            const { files } = inputImprovedInitiative;
            if (!files?.length) return;
            try {
                const { files } = inputImprovedInitiative;
                if (!files?.length) return;
                const monsters = await this.importer.import(files, "improved");
                if (monsters && monsters.length) {
                    await this.plugin.saveMonsters(monsters);
                }
                this.display();
            } catch (e) {}
        };

        importImprovedInitiative.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import Improved Initiative Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputImprovedInitiative);
            b.onClick(() => inputImprovedInitiative.click());
        });

        const importCritterDB = new Setting(importAdditional)
            .setName("Import CritterDB Data")
            .setDesc("Only import content that you own.");
        const inputCritterDB = createEl("input", {
            attr: {
                type: "file",
                name: "critterdb",
                accept: ".json",
                multiple: true
            }
        });

        inputCritterDB.onchange = async () => {
            const { files } = inputCritterDB;
            if (!files?.length) return;
            try {
                const { files } = inputCritterDB;
                if (!files?.length) return;
                const monsters = await this.importer.import(files, "critter");
                if (monsters && monsters.length) {
                    await this.plugin.saveMonsters(monsters);
                }
                this.display();
            } catch (e) {}
        };

        importCritterDB.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import CritterDB Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputCritterDB);
            b.onClick(() => inputCritterDB.click());
        });

        const import5eTools = new Setting(importAdditional)
            .setName("Import 5e.tools Data")
            .setDesc("Only import content that you own.");
        const input5eTools = createEl("input", {
            attr: {
                type: "file",
                name: "fivetools",
                accept: ".json",
                multiple: true
            }
        });

        input5eTools.onchange = async () => {
            const { files } = input5eTools;
            if (!files?.length) return;
            const monsters = await this.importer.import(files, "5e");
            if (monsters && monsters.length) {
                await this.plugin.saveMonsters(monsters);
            }
            this.display();
        };

        import5eTools.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import 5e.tools Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(input5eTools);
            b.onClick(() => input5eTools.click());
        });
        const importTetra = new Setting(importAdditional)
            .setName("Import TetraCube Data")
            .setDesc("Only import content that you own.");
        const inputTetra = createEl("input", {
            attr: {
                type: "file",
                name: "tetra",
                accept: ".json, .monster",
                multiple: true
            }
        });
        inputTetra.onchange = async () => {
            const { files } = inputTetra;
            if (!files?.length) return;
            const monsters = await this.importer.import(files, "tetra");
            if (monsters && monsters.length) {
                await this.plugin.saveMonsters(monsters);
            }
            this.display();
        };
        importTetra.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import TetraCube Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputTetra);
            b.onClick(() => inputTetra.click());
        });
        const importPF2EMonsterTools = new Setting(importAdditional)
            .setName("Import PF2eMonsterTools Data")
            .setDesc("Only import content that you own.");
        const inputPF2EMonsterTools = createEl("input", {
            attr: {
                type: "file",
                name: "PF2eMonsterTool",
                accept: ".json, .monster",
                multiple: true
            }
        });
        inputPF2EMonsterTools.onchange = async () => {
            const { files } = inputPF2EMonsterTools;
            if (!files?.length) return;
            const monsters = await this.importer.import(files, "PF2eMonsterTool");
            if (monsters && monsters.length) {
                await this.plugin.saveMonsters(monsters);
            }
            this.display();
        };
        importPF2EMonsterTools.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import PF2EMonsterTools Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputPF2EMonsterTools);
            b.onClick(() => inputPF2EMonsterTools.click());
        });
        // import Pathbuilder
        const importPathbuilder = new Setting(importAdditional)
            .setName("Import Pathbuilder Data")
            .setDesc("Import a PC or NPC exported from Pathbuilder2e.");
        const inputPathbuilder = createEl("input", {
            attr: {
                type: "file",
                name: "pathbuilder",
                accept: ".json",
                multiple: true
            }
        });
        inputPathbuilder.onchange = async () => {
            const { files } = inputPathbuilder;
            if (!files.length) return;
            const monsters = await this.importer.import(files, "pathbuilder");
            if (monsters && monsters.length) {
                await this.plugin.saveMonsters(monsters);
            }
            this.display();
        };
        importPathbuilder.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip(
                "Import Pathbuilder Data"
            );
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputPathbuilder);
            b.onClick(() => inputPathbuilder.click());
        });



        const importGeneric = new Setting(importAdditional)
            .setName("Import Generic Data")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Import generic JSON files. JSON objects will be imported "
                    });
                    e.createEl("strong", { text: "as-is" });
                    e.createSpan({ text: " and all objects must have the " });
                    e.createEl("code", { text: "name" });
                    e.createSpan({ text: " property." });
                })
            );
        const inputGeneric = createEl("input", {
            attr: {
                type: "file",
                name: "generic",
                accept: ".json, .monster",
                multiple: true
            }
        });
        inputGeneric.onchange = async () => {
            const { files } = inputGeneric;
            if (!files?.length) return;
            const monsters = await this.importer.import(files, "generic");
            if (monsters && monsters.length) {
                await this.plugin.saveMonsters(monsters);
            }
            this.display();
        };
        importGeneric.addButton((b) => {
            b.setButtonText("Choose File(s)").setTooltip("Import Generic Data");
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputGeneric);
            b.onClick(() => inputGeneric.click());
        });
    }
    generateMonsters(containerEl: HTMLDivElement) {
        this.$creatures?.$destroy();
        containerEl.empty();
        new Setting(containerEl).setHeading().setName("Bestiary");
        const additionalContainer = containerEl.createDiv(
            "statblock-additional-container statblock-monsters"
        );
        new Setting(additionalContainer)
            .setName("Add Creature")
            .addButton((b) => {
                b.setIcon("plus-with-circle").onClick(() => {
                    const modal = new EditMonsterModal(this.plugin);
                    modal.onClose = () => {
                        this.generateMonsters(containerEl);
                    };
                    modal.open();
                });
            });

        const ancestor = this.containerEl.closest(".statblock-settings")!;
        const { backgroundColor, paddingTop } = getComputedStyle(ancestor);

        this.$creatures = new Creatures({
            target: additionalContainer,
            props: {
                plugin: this.plugin,
                backgroundColor,
                paddingTop
            }
        });
    }
    generateItems(containerEl: HTMLDivElement) {
        this.$items?.$destroy();
        containerEl.empty();
        new Setting(containerEl).setHeading().setName("Itemary");
        const additionalContainer = containerEl.createDiv(
            "statblock-additional-container statblock-items"
        );
        new Setting(additionalContainer)
            .setName("Add Item")
            .addButton((b) => {
                b.setIcon("plus-with-circle").onClick(() => {
                    const modal = new EditItemModal(this.plugin);
                    modal.onClose = () => {
                        this.generateItems(containerEl);
                    };
                    modal.open();
                });
            });

        const ancestor = this.containerEl.closest(".statblock-settings")!;
        const { backgroundColor, paddingTop } = getComputedStyle(ancestor);

        this.$items = new Items({
            target: additionalContainer,
            props: {
                plugin: this.plugin,
                backgroundColor,
                paddingTop
            }
        });
    }
    override hide() {
        this.$creatures?.$destroy();
        this.$items?.$destroy();
        this.$creatures = this.$items = undefined;
    }
}
