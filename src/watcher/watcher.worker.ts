import type { Item, Monster } from "index";
import copy from "fast-copy";
import type { CachedMetadata, FrontMatterInfo } from "obsidian";
import { transformTraits } from "src/util/util";
import YAML from "yaml";
import { LinkStringifier } from "src/parser/stringifier";
import { BLOCK_NAMES, type BlockKind, type FileBlock } from "./blocks";

interface FileDetails {
    path: string;
    basename: string;
    mtime: number;
}


interface IWorkerData {
    debug: boolean;
    queue: string[];
    file: {
        blocks: FileBlock[];
        content: string;
        info: FrontMatterInfo;
        file: FileDetails;
    };
    get: string;
    done: string;
    update: {
        kind: BlockKind;
        source: Monster | Item;
        path: string;
    };
    save: void;
    read: string;
    content: {
        path: string;
        content: string;
    };
}

interface WorkerMessage<T extends keyof IWorkerData> {
    type: T;
    data: IWorkerData[T];
}

export type WorkerData<T extends keyof IWorkerData> = IWorkerData[T];

export type DebugMessage = WorkerMessage<"debug">;
export type QueueMessage = WorkerMessage<"queue">;
export type FileCacheMessage = WorkerMessage<"file">;
export type GetFileCacheMessage = WorkerMessage<"get">;
export type FinishFileMessage = WorkerMessage<"done">;
export type UpdateEventMessage = WorkerMessage<"update">;
export type SaveMessage = WorkerMessage<"save">;

const ctx: Worker = self as any;

class Parser {
    queue: string[] = [];
    parsing: boolean = false;
    debug: boolean;

    constructor() {
        //Add Files to Queue
        ctx.addEventListener("message", (event: MessageEvent<QueueMessage>) => {
            if (event.data.type == "queue") {
                this.add(...event.data.data);

                if (this.debug) {
                    console.debug(
                        `Fantasy Statblocks: Received queue message for ${event.data.data.length} paths`
                    );
                }
            }
        });
        ctx.addEventListener("message", (event: MessageEvent<DebugMessage>) => {
            if (event.data.type == "debug") {
                this.debug = event.data.data;
            }
        });
    }
    add(...paths: string[]) {
        if (this.debug) {
            console.debug(
                `Fantasy Statblocks: Adding ${paths.length} paths to queue`
            );
        }
        this.queue.push(...paths);
        if (!this.parsing) this.parse();
    }
    processContent(kind: BlockKind, content: string, file: FileDetails) {
        if (this.debug)
            console.debug(`Fantasy Statblocks: Process Content: ${file.path}`);
        let block = this.findFirstBlock(BLOCK_NAMES[kind], content);
        if (block) {
            if (this.debug)
                console.debug(
                    `Fantasy Statblocks: found ${
                        BLOCK_NAMES[kind]
                    }: ${JSON.stringify(block)}`
                );

            const frontmatter = LinkStringifier.transformSource(block);
            const source: Monster | Item = Object.assign(
                {},
                YAML.parse(frontmatter),
                {
                    mtime: file.mtime
                }
            );
            if (this.debug)
                console.debug(`Fantasy Statblocks: ${JSON.stringify(source)}`);
            this.processSource(kind, source, file);
        }
    }

    findFirstBlock(name: string, content: string): string {
        let matches = content.match(
            new RegExp(`^\`\`\`[^\\S\\r\\n]*${name}\\s?\\n([\\s\\S]+?)^\`\`\``, "m")
        );
        if (matches) {
            return matches[1];
        }
        return null;
    }
    async parse() {
        this.parsing = true;
        while (this.queue.length) {
            const path = this.queue.shift();
            if (this.debug) {
                console.debug(
                    `Fantasy Statblocks: Parsing ${path} for statblocks (${this.queue.length} to go)`
                );
            }
            const event = await this.getFileData(path);

            if (!path.endsWith(".md")) {
                continue;
            }
            if (!event.data) continue;

            const { file, blocks } = event.data;

            for (const { kind, mode } of blocks) {
                try {
                    if (mode === "inline") {
                        //statblock or itemblock codeblock
                        this.processContent(kind, event.data.content, file);
                    } else {
                        //frontmatter
                        this.parseFrontmatter(kind, event.data.info, file);
                    }
                } catch (e) {
                    console.error(
                        `There was an error parsing the ${BLOCK_NAMES[kind]} in ${path}: \n\n${e.message}`
                    );
                }
            }

            ctx.postMessage<FinishFileMessage>({ type: "done", data: path });
        }
        this.parsing = false;
        ctx.postMessage<SaveMessage>({ type: "save", data: null });
    }

    async getFileData(path: string): Promise<FileCacheMessage | null> {
        return new Promise((resolve) => {
            ctx.addEventListener(
                "message",
                (event: MessageEvent<FileCacheMessage | null>) => {
                    if (event.data.type == "file") {
                        resolve(event.data);
                    }
                }
            );
            ctx.postMessage<GetFileCacheMessage>({ data: path, type: "get" });
        });
    }
    parseFrontmatter(kind: BlockKind, info: FrontMatterInfo, file: FileDetails) {
        if (!info.exists) return;

        const frontmatter = LinkStringifier.transformYamlSource(
            info.frontmatter
        );

        const source: Monster | Item = this.validate(
            Object.assign({}, copy(YAML.parse(frontmatter)), {
                mtime: file.mtime
            })
        );

        if (source.traits) {
            source.traits = transformTraits([], source.traits);
        }
        this.processSource(kind, source, file);
    }

    private processSource(
        kind: BlockKind,
        monster: Monster | Item,
        file: FileDetails
    ) {
        if (monster.actions) {
            monster.actions = transformTraits([], monster.actions);
        }
        if (monster.bonus_actions) {
            monster.bonus_actions = transformTraits([], monster.bonus_actions);
        }
        if (monster.reactions) {
            monster.reactions = transformTraits([], monster.reactions);
        }
        if (monster.legendary_actions) {
            monster.legendary_actions = transformTraits(
                [],
                monster.legendary_actions
            );
        }
        const link = `${BLOCK_NAMES[kind]}-link`;
        if (monster[link] && monster[link].startsWith("#")) {
            monster[link] = `[${monster.name}](${file.path}${monster[link]})`;
        }

        if (this.debug)
            console.debug(
                `Fantasy Statblocks: Adding ${monster.name} to ${
                    kind == "item" ? "itemary" : "bestiary"
                } from ${file.basename}`
            );

        ctx.postMessage<UpdateEventMessage>({
            type: "update",
            data: { kind, source: monster, path: file.path }
        });
    }
    validate(draft: Partial<Monster | Item>): Monster | Item {
        return draft as Monster | Item;
    }
}
new Parser();
