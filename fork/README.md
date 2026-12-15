# Fork maintenance

This fork carries changes that are proposed upstream but not (yet) merged.

- `up/…` branches: one change each, based on `upstream/main`. Changes asked
  for in review go on the branch. Once upstream merges one, remove it from
  `branches.txt`.
- `fork/tooling`: fork-only things (this folder, dev builds into the plugin
  folder).
- `develop`: the version to install, rebuilt from scratch with
  `fork/rebuild-develop.sh` (upstream/main + the branches in `branches.txt`).
  It's force-pushed on each rebuild; update checkouts with
  `git fetch && git reset --hard origin/develop`.

After an upstream release: `git fetch upstream`, rebase the `up/…` branches
that conflict, then `fork/rebuild-develop.sh --push`.

## Releases

`fork/release.sh` tags `origin/develop` with the next fork version and pushes
the tag; the workflow "Fork release" builds it and publishes `main.js`,
`manifest.json` and `styles.css`, so BRAT can install the fork
(`pvbergen/fantasy-statblocks`).

Fork versions: upstream 4.10.3 → 4.10.301, 4.10.302, … They stay above
upstream's patch releases, so Obsidian doesn't offer to replace the fork with
upstream. Once upstream releases a new minor version, rebuild `develop` and
release again.

## Upstream check

The workflow "Check upstream" (daily, or run it by hand in Actions) runs
`fork/check-upstream.sh` and opens an issue once per finding:

- upstream released a new version: with a trial merge of every branch in
  `branches.txt` onto it (conflicting branches named) and a build;
- upstream merged one of the `up/…` branches: remove it from `branches.txt`.

Locally: `fork/check-upstream.sh` prints the findings as JSON
(`BASED_ON=4.10.2` pretends `develop` is older, to test).
