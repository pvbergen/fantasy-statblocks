#!/usr/bin/env bash
# Tags origin/develop with the next fork version and pushes the tag; the
# workflow "Fork release" builds and publishes it.
#   upstream 4.10.3 → 4.10.301, then 4.10.302, …
set -euo pipefail
git fetch --quiet --tags origin
commit=$(git rev-parse origin/develop)
base=$(git show "$commit:manifest.json" | jq -r .version)
IFS=. read -r major minor patch <<<"$base"
n=1
while git rev-parse -q --verify "refs/tags/$major.$minor.$((patch * 100 + n))" >/dev/null; do
	n=$((n + 1))
done
version="$major.$minor.$((patch * 100 + n))"
git tag -a "$version" -m "Fork release $version (upstream $base)" "$commit"
git push --quiet origin "refs/tags/$version"
echo "Tagged $(git rev-parse --short "$commit") as $version; the release workflow builds it."
