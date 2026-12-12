#!/usr/bin/env bash
# Rebuilds `develop` from scratch: upstream/main plus every branch listed in
# fork/branches.txt (read from origin/fork/tooling), merged in that order.
#
#   fork/rebuild-develop.sh          build `develop-new` and check it
#   fork/rebuild-develop.sh --push   also replace `develop` with it (force push)
#
# A conflict stops the script and names the branch: rebase that branch onto
# upstream/main, push it, and run the script again.
set -euo pipefail

push=false
[[ "${1:-}" == "--push" ]] && push=true

if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
	echo "The working tree has changes; commit or stash them first." >&2
	exit 1
fi

git fetch --quiet upstream
git fetch --quiet --prune origin

mapfile -t branches < <(git show origin/fork/tooling:fork/branches.txt | sed 's/#.*//' | awk 'NF')

git switch --quiet -C develop-new upstream/main
for branch in "${branches[@]}"; do
	if ! git merge --quiet --no-ff -m "Merge $branch" "origin/$branch" >/dev/null; then
		git merge --abort
		echo "Conflict merging $branch: rebase it onto upstream/main, push it, run again." >&2
		exit 1
	fi
	echo "merged $branch"
done

npm ci --ignore-scripts >/dev/null
npm run build >/dev/null
echo "develop-new builds: $(git rev-parse --short HEAD) on upstream $(git rev-parse --short upstream/main)"

if $push; then
	git push --quiet --force-with-lease=develop origin develop-new:develop
	git branch --quiet -f develop develop-new
	echo "Pushed as develop. Plugin folders tracking it: git fetch && git reset --hard origin/develop"
else
	echo "Check it, then run again with --push."
fi
