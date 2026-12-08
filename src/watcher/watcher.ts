import {
    Component,
    Notice,
    Platform,
    TAbstractFile,
    TFile,
    TFolder,
    getFrontMatterInfo
} from "obsidian";
import type StatBlockPlugin from "src/main";
//have to ignore until i fix typing issue
//@ts-expect-error
import FSWorker, {
    GetFileCacheMessage,
    FileCacheMessage,
    QueueMessage,
    UpdateEventMessage,
    SaveMessage,
    DebugMessage
} from "./watcher.worker";
import { BLOCK_NAMES, type BlockKind, type FileBlock } from "./blocks";
import { Bestiary } from "src/bestiary/bestiary";
import { Itemary } from "src/itemary/itemary";
import type { Item, Monster } from "index";

/** Where the parsed blocks of each kind are stored. */
interface Store {
    name: string;
    get(name: string): { mtime?: number } | undefined;
    has(name: string): boolean;
    add(source: Monster | Item): void;
    remove(name: string): void;
    setResolved(resolved: boolean): void;
}
const STORES: Record<BlockKind, Store> = {
    monster: {
        name: "bestiary",
        get: (name) => Bestiary.get(name),
        has: (name) => Bestiary.hasCreature(name),
        add: (source) => Bestiary.addEphemeralCreature(source as Monster),
        remove: (name) => Bestiary.removeEphemeralCreature(name),
        setResolved: (resolved) => Bestiary.setResolved(resolved)
    },
    item: {
        name: "itemary",
        get: (name) => Itemary.get(name),
        has: (name) => Itemary.hasItem(name),
        add: (source) => Itemary.addEphemeralItem(source as Item),
        remove: (name) => Itemary.removeEphemeralItem(name),
        setResolved: (resolved) => Itemary.setResolved(resolved)
    }
};
const KINDS = Object.keys(STORES) as BlockKind[];

declare global {
    interface Worker {
        postMessage<T>(message: T, transfer?: Transferable[]): void;
    }
}

class WatcherClass extends Component {
    announce: boolean;
    plugin: StatBlockPlugin;
    get metadataCache() {
        return this.plugin.app.metadataCache;
    }
    get vault() {
        return this.plugin.app.vault;
    }

    /** Per kind: path of each parsed note and the name of its block. */
    watchPaths: Record<BlockKind, Map<string, string>> = {
        monster: new Map(),
        item: new Map()
    };
    isWatched(path: string) {
        return KINDS.some((kind) => this.watchPaths[kind].has(path));
    }
    /** Kinds whose blocks a note defines in its frontmatter. */
    getFlaggedKinds(frontmatter: Record<string, any> | undefined) {
        return KINDS.filter((kind) => frontmatter?.[BLOCK_NAMES[kind]]);
    }
    setResolved(resolved: boolean) {
        for (const kind of KINDS) STORES[kind].setResolved(resolved);
    }

    workers: FSWorker[] = [];
    index = 0;

    queue: Set<string> = new Set();

    setDebug() {
        for (const worker of this.workers) {
            worker.postMessage<DebugMessage>({
                type: "debug",
                data: this.plugin.settings.debug
            });
        }
    }
    initialize(plugin: StatBlockPlugin) {
        this.plugin = plugin;
        return this;
    }
    onload() {
        this.setDebug();
        /** Metadata for a file has changed and the file should be checked. */
        this.registerEvent(
            this.metadataCache.on("changed", async (file) => {
                if (!this.plugin.settings.autoParse) return;
                const { frontmatter } =
                    this.metadataCache.getFileCache(file) ?? {};
                const flagged = this.getFlaggedKinds(frontmatter);
                for (const kind of KINDS) {
                    if (
                        !flagged.includes(kind) &&
                        this.watchPaths[kind].has(file.path)
                    ) {
                        this.delete(file.path, kind);
                    }
                }
                if (!flagged.length) return;
                if (this.plugin.settings.debug)
                    console.debug(`Fantasy Statblocks: Reparsing ${file.name}`);
                this.parsePath(file);
            })
        );
        /** A file has been renamed and should be checked for events.
         * Could this be hashed?
         */
        //TODO: Refactor
        this.registerEvent(
            this.vault.on("rename", async (abstractFile, oldPath) => {
                if (!this.plugin.settings.autoParse) return;
                if (!(abstractFile instanceof TFile)) return;
                if (!this.isWatched(oldPath)) return;

                if (this.plugin.settings.debug)
                    console.debug(
                        `Fantasy Statblocks: Handling rename of ${oldPath} to ${abstractFile.path}`
                    );
                await this.delete(oldPath);
                this.parsePath(abstractFile);
            })
        );
        /** A file has been deleted and should be checked for events to unlink. */
        //TODO: Refactor
        this.registerEvent(
            this.vault.on("delete", (abstractFile) => {
                if (!this.plugin.settings.autoParse) return;
                if (!(abstractFile instanceof TFile)) return;
                if (!this.isWatched(abstractFile.path)) return;
                this.delete(abstractFile.path);
            })
        );

        //worker messages

        const cores = Platform.isIosApp
            ? 2
            : Math.max(Math.ceil(navigator.hardwareConcurrency / 2), 2);
        for (let i = 0; i < cores; i++) {
            const worker = new FSWorker();
            this.workers.push(worker);
            /** The worker will ask for file information from files in its queue here */
            worker.addEventListener(
                "message",
                async (event: MessageEvent<GetFileCacheMessage>) => {
                    if (event.data.type == "get") {
                        const path = event.data.data;
                        const abstract =
                            this.plugin.app.vault.getAbstractFileByPath(path);
                        this.queue.delete(path);
                        if (abstract instanceof TFile) {
                            const data = await this.getFileInformation(
                                abstract
                            );

                            worker.postMessage<FileCacheMessage>(
                                data ?? { type: "file" }
                            );
                        } else {
                            worker.postMessage<Partial<FileCacheMessage>>({
                                type: "file"
                            });
                            this.parsePath(abstract);
                        }
                    }
                }
            );

            /** The worker has found an event that should be updated. */
            worker.addEventListener(
                "message",
                async (evt: MessageEvent<UpdateEventMessage>) => {
                    if (evt.data.type == "update") {
                        let { kind, source, path } = evt.data.data;
                        const store = STORES[kind];

                        let update = store.has(source.name);
                        source.path = path;

                        store.add(source);

                        this.watchPaths[kind].set(path, source.name);

                        if (this.plugin.settings.debug)
                            console.debug(
                                `Fantasy Statblocks: ${
                                    update ? "Updated" : "Added"
                                } ${source.name}`
                            );
                    }
                }
            );

            /** The worker has parsed all files in its queue. */
            worker.addEventListener(
                "message",
                async (evt: MessageEvent<SaveMessage>) => {
                    if (evt.data.type == "save") {
                        await this.save();
                    }
                }
            );
        }

        this.plugin.app.workspace.onLayoutReady(() => {
            if (!this.plugin.settings.autoParse) {
                this.setResolved(true);
                return;
            }
            this.start(true);
        });
    }
    async save() {
        //still have files queued
        if (this.queue.size) return;
        if (this.startTime) {
            console.info(
                `Fantasy Statblocks: Frontmatter Parsing Complete in ${(
                    (Date.now() - this.startTime) /
                    1000
                ).toLocaleString()} seconds.`
            );
            this.startTime = 0;
        }
        if (this.announce) {
            new Notice("Fantasy Statblocks: Frontmatter Parsing complete.");
            this.announce = false;
        }
        this.setResolved(true);
    }
    /** Removes the blocks of a note, of one kind or of all kinds. */
    async delete(path: string, kind?: BlockKind) {
        for (const k of kind ? [kind] : KINDS) {
            const name = this.watchPaths[k].get(path);
            if (name == null) continue;
            STORES[k].remove(name);
            this.watchPaths[k].delete(path);
            if (this.plugin.settings.debug)
                console.debug(
                    `Fantasy Statblocks: Removing '${path}' from ${STORES[k].name}`
                );
        }
    }
    startTime: number;
    start(announce = false) {
        this.setResolved(false);
        this.announce = announce;
        this.startTime = Date.now();
        console.info("Fantasy Statblocks: Starting Frontmatter Parsing.");
        if (!this.plugin.settings.paths?.length) {
            this.plugin.settings.paths = ["/"];
        }
        let isParsing = false;
        for (const path of this.plugin.settings.paths) {
            const folder = this.vault.getAbstractFileByPath(path);
            if (!folder) continue;
            isParsing = true;
            this.parsePath(folder);
        }
        if (!isParsing) {
            this.save();
        }
    }
    pathContainsFile(file: TAbstractFile) {
        if (
            !this.plugin.settings.paths.length ||
            this.plugin.settings.paths.contains("/")
        )
            return true;

        for (const path of this.plugin.settings.paths) {
            if (file.path.startsWith(path)) return true;
        }
        return false;
    }
    parsePath(folder: TAbstractFile) {
        if (!this.pathContainsFile(folder)) return;
        const parsing: Set<string> = new Set();
        for (const path of this.getFiles(folder)) {
            parsing.add(path);
        }

        this.startParsing([...parsing]);
    }
    startParsing(paths: string[]) {
        if (paths.length) {
            for (const path of paths) {
                this.queue.add(path);
            }
            this.workers[this.index].postMessage<QueueMessage>({
                type: "queue",
                data: paths
            });
            this.index = (this.index + 1) % this.workers.length;
        }
    }
    async getFileInformation(file: TFile): Promise<FileCacheMessage | null> {
        const cache = this.plugin.app.metadataCache.getFileCache(file);
        const blocks: FileBlock[] = [];
        for (const kind of KINDS) {
            const flag = cache?.frontmatter?.[BLOCK_NAMES[kind]];
            if (flag !== true && flag !== "true" && flag !== "inline") continue;
            blocks.push({
                kind,
                mode: flag == "inline" ? "inline" : "frontmatter"
            });
        }
        /** Skip notes whose blocks are all parsed and unchanged. */
        const upToDate = blocks.every(({ kind }) => {
            const name = this.watchPaths[kind].get(file.path);
            return (
                name != null &&
                STORES[kind].get(name)?.mtime == file.stat.mtime
            );
        });
        if (!blocks.length || upToDate) return null;

        const content = await this.plugin.app.vault.cachedRead(file);
        const info = getFrontMatterInfo(content);

        return {
            type: "file",
            data: {
                blocks,
                content,
                info,
                file: {
                    path: file.path,
                    basename: file.basename,
                    mtime: file.stat.mtime
                }
            }
        };
    }
    getFiles(folder: TAbstractFile): string[] {
        let files = [];
        if (folder instanceof TFolder) {
            for (const child of folder.children) {
                files.push(child.path);
            }
        }
        if (folder instanceof TFile && folder.extension === "md") {
            files.push(folder.path);
        }
        return files;
    }
    async reparseVault() {
        this.start(false);
    }
    onunload() {
        for (const worker of this.workers) {
            worker.terminate();
        }
        this.workers = [];
    }
}

export const Watcher = new WatcherClass();
