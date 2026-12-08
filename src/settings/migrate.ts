import fastCopy from "fast-copy";
import type { LayoutSettings, StatblockData } from "index";
import type {
    DefaultLayout,
    Layout,
    StatblockItem
} from "src/layouts/layout.types";

/**
 * Keys of the saved data that are no longer part of `StatblockData`.
 */
export interface LegacyData {
    /** Before layout settings were split into statblocks and itemblocks. */
    layouts?: Layout[];
    defaultLayouts?: DefaultLayout[] | Record<string, DefaultLayout>;
    default?: string;

    /** Development builds of itemblocks. */
    itemLayouts?: Layout[];
    itemDefaultLayouts?: DefaultLayout[] | Record<string, DefaultLayout>;
    itemDefault?: string;
    statBlock?: Partial<StoredLayoutSettings>;
    itemBlock?: Partial<StoredLayoutSettings>;
}

/** Layout settings as saved, possibly by an older version. */
type StoredLayoutSettings = Omit<LayoutSettings, "defaultLayouts"> & {
    defaultLayouts: DefaultLayout[] | Record<string, DefaultLayout>;
    /** Moved to `StatblockData` by development builds of itemblocks. */
    showAdvanced?: boolean;
    alwaysImport?: boolean;
};

type StoredData = Partial<Omit<StatblockData, LayoutSettingsKey>> &
    Partial<Record<LayoutSettingsKey, Partial<StoredLayoutSettings>>> &
    LegacyData;

type LayoutSettingsKey = "statBlockLayoutSettings" | "itemBlockLayoutSettings";

/** The same layout settings in the formats of different versions. */
type StoredCandidates = (Partial<StoredLayoutSettings> | undefined)[];

const LEGACY_KEYS: (keyof LegacyData)[] = [
    "layouts",
    "defaultLayouts",
    "default",
    "itemLayouts",
    "itemDefaultLayouts",
    "itemDefault",
    "statBlock",
    "itemBlock"
];

export interface MigrationOptions {
    /** Built-in layouts for statblocks. */
    statBlockLayouts: DefaultLayout[];
    /** Built-in layouts for itemblocks. */
    itemBlockLayouts: DefaultLayout[];
    /** Generates an ID for a custom layout. */
    newId: () => string;
}

/**
 * Builds the plugin settings from the saved data, migrating data saved by
 * older versions. Does not modify `data` or `defaults`.
 */
export function migrateSettings(
    data: StoredData | null | undefined,
    defaults: StatblockData,
    options: MigrationOptions
): StatblockData {
    const stored: StoredData = fastCopy(data ?? {});
    const settings = {
        ...fastCopy(defaults),
        ...stored
    } as StatblockData & LegacyData;

    /**
     * Development builds of itemblocks saved some layouts in the new format
     * while others stayed in the old one, so all formats are merged, the
     * newest first.
     */
    const statBlock: StoredCandidates = [
        stored.statBlockLayoutSettings,
        stored.statBlock,
        {
            layouts: stored.layouts,
            defaultLayouts: stored.defaultLayouts,
            default: stored.default
        }
    ];
    const itemBlock: StoredCandidates = [
        stored.itemBlockLayoutSettings,
        stored.itemBlock,
        {
            layouts: stored.itemLayouts,
            defaultLayouts: stored.itemDefaultLayouts,
            default: stored.itemDefault
        }
    ];

    /** Development builds kept these per layout settings. */
    settings.showAdvanced =
        stored.showAdvanced ??
        statBlock.find((c) => c?.showAdvanced != null)?.showAdvanced ??
        defaults.showAdvanced;
    settings.alwaysImport =
        stored.alwaysImport ??
        statBlock.find((c) => c?.alwaysImport != null)?.alwaysImport ??
        defaults.alwaysImport;

    settings.statBlockLayoutSettings = normalizeLayoutSettings(
        statBlock,
        defaults.statBlockLayoutSettings,
        options.statBlockLayouts,
        /** Custom layouts got IDs when default layouts were integrated. */
        settings.defaultLayoutsIntegrated ? null : options.newId
    );
    settings.itemBlockLayoutSettings = normalizeLayoutSettings(
        itemBlock,
        defaults.itemBlockLayoutSettings,
        options.itemBlockLayouts,
        null
    );
    settings.defaultLayoutsIntegrated = true;

    for (const key of LEGACY_KEYS) {
        delete settings[key];
    }
    return settings;
}

function normalizeLayoutSettings(
    candidates: StoredCandidates,
    defaults: LayoutSettings,
    builtIn: DefaultLayout[],
    newId: (() => string) | null
): LayoutSettings {
    const stored = candidates.filter(
        (c): c is Partial<StoredLayoutSettings> =>
            c != null && typeof c === "object"
    );

    /**
     * Layout names are unique, so an older copy of a layout is recognised
     * by its ID or its name.
     */
    const layouts: Layout[] = [];
    for (const candidate of stored) {
        if (!Array.isArray(candidate.layouts)) continue;
        const known = new Set(layouts.flatMap(({ id, name }) => [id, name]));
        for (const layout of candidate.layouts) {
            if (known.has(layout.id) || known.has(layout.name)) continue;
            layouts.push(layout);
        }
    }
    if (!stored.some((c) => Array.isArray(c.layouts))) {
        layouts.push(...fastCopy(defaults.layouts));
    }
    if (newId) {
        for (const layout of layouts) {
            layout.id = newId();
        }
    }

    /** Earlier candidates win. */
    const defaultLayouts: Record<string, DefaultLayout> = Object.assign(
        {},
        fastCopy(defaults.defaultLayouts),
        ...stored
            .map((c) => toDefaultLayoutMap(c.defaultLayouts ?? {}))
            .reverse()
    );
    for (const layout of builtIn) {
        const existing = defaultLayouts[layout.id];
        if (!existing || layout.version == null) continue;
        if ((existing.version ?? 0) >= layout.version) continue;
        if (existing.edited) {
            existing.updatable = true;
            continue;
        }
        existing.blocks = fastCopy(layout.blocks);
    }

    for (const layout of layouts) {
        fixSpells(layout.blocks ?? []);
    }

    const all = [...builtIn, ...layouts];
    let defaultLayout = defaults.default;
    for (const candidate of stored) {
        const resolved =
            candidate.default != null
                ? resolveLayoutId(candidate.default, all)
                : null;
        if (resolved != null) {
            defaultLayout = resolved;
            break;
        }
    }

    return { layouts, defaultLayouts, default: defaultLayout };
}

/**
 * Old versions saved all default layouts as an array; only removed or
 * edited ones need to be kept.
 */
function toDefaultLayoutMap(
    defaultLayouts: DefaultLayout[] | Record<string, DefaultLayout>
): Record<string, DefaultLayout> {
    if (!Array.isArray(defaultLayouts)) return defaultLayouts ?? {};
    const map: Record<string, DefaultLayout> = {};
    for (const layout of defaultLayouts) {
        if (layout.removed || layout.edited) {
            map[layout.id] = layout;
        }
    }
    return map;
}

/** Old versions saved the default layout by name instead of ID. */
function resolveLayoutId(value: string, layouts: Layout[]): string | null {
    if (layouts.some(({ id }) => id == value)) return value;
    return layouts.find(({ name }) => name == value)?.id ?? null;
}

function fixSpells(blocks: StatblockItem[]) {
    for (const block of blocks) {
        if (block.type == "spells") {
            if (!block.properties.length) block.properties.push("spells");
        }
        if ("nested" in block) {
            fixSpells(block.nested);
        }
    }
}
