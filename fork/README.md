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
