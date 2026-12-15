#!/usr/bin/env bash
# Checks upstream for news that concern the fork and prints findings as a JSON
# array of {"title", "body"} (empty array: nothing new):
# - a release newer than the one `develop` is based on, with a trial merge of
#   every branch in fork/branches.txt onto it (conflicts named, then a build);
# - fork branches whose upstream PR was merged (remove them from branches.txt).
# Used by .github/workflows/check-upstream.yml; runs locally too.
#   fork/check-upstream.sh [--no-build]
set -euo pipefail

UPSTREAM_REPO=Obsidian-TTRPG-Community/fantasy-statblocks
FORK_OWNER=pvbergen
build=true
[[ "${1:-}" == "--no-build" ]] && build=false

api() {
	curl -fsSL -H "Accept: application/vnd.github+json" \
		${GH_TOKEN:+-H "Authorization: Bearer $GH_TOKEN"} "https://api.github.com/$1"
}

git remote get-url upstream >/dev/null 2>&1 ||
	git remote add upstream "https://github.com/$UPSTREAM_REPO.git"
git fetch --quiet --tags upstream
git fetch --quiet origin

mapfile -t branches < <(git show origin/fork/tooling:fork/branches.txt | sed 's/#.*//' | awk 'NF')
# BASED_ON: pretend develop is based on another version (to test).
based_on=${BASED_ON:-$(git show origin/develop:manifest.json | jq -r .version)}
latest=$(api "repos/$UPSTREAM_REPO/releases/latest" | jq -r .tag_name)

findings=()
add() { findings+=("$(jq -n --arg title "$1" --arg body "$2" '{title: $title, body: $body}')"); }

# Fork branches merged upstream.
while IFS=$'\t' read -r branch number; do
	[[ -z "$branch" ]] && continue
	if printf '%s\n' "${branches[@]}" | grep -qx "$branch"; then
		add "Upstream merged $branch (#$number)" "Upstream merged https://github.com/$UPSTREAM_REPO/pull/$number from \`$branch\`.

Once it's in an upstream release: remove \`$branch\` from \`fork/branches.txt\` (branch \`fork/tooling\`), run \`fork/rebuild-develop.sh --push\` and release the fork again (\`fork/release.sh\`)."
	fi
done < <(api "repos/$UPSTREAM_REPO/pulls?state=closed&per_page=100" |
	jq -r --arg owner "$FORK_OWNER" '.[] | select(.merged_at != null and (.head.repo.owner.login // "") == $owner) | [.head.ref, .number] | @tsv')

# A new release: try the fork's branches on top of it.
if [[ "$latest" != "$based_on" ]]; then
	dir=$(mktemp -d)
	git worktree add --quiet --detach "$dir" "refs/tags/$latest" 2>/dev/null ||
		git worktree add --quiet --detach "$dir" upstream/main
	conflicts=()
	merged=()
	for branch in "${branches[@]}"; do
		if git -C "$dir" -c user.name=check -c user.email=check@localhost merge --quiet --no-ff --no-edit "origin/$branch" >/dev/null 2>&1; then
			merged+=("$branch")
		else
			git -C "$dir" merge --abort
			conflicts+=("$branch")
		fi
	done
	result=""
	if ((${#conflicts[@]})); then
		result="Conflicts with $latest (rebase these onto upstream/main, push, then rebuild):
$(printf -- '- `%s`\n' "${conflicts[@]}")"
	elif $build; then
		if (cd "$dir" && npm ci --ignore-scripts >/dev/null 2>&1 && npm run build >/dev/null 2>&1); then
			result="All branches merge cleanly onto $latest and the result builds."
		else
			result="All branches merge cleanly onto $latest, but the build fails. Check with \`fork/rebuild-develop.sh\`."
		fi
	else
		result="All branches merge cleanly onto $latest (not built)."
	fi
	git worktree remove --force "$dir"
	add "Upstream released $latest" "Upstream released [$latest](https://github.com/$UPSTREAM_REPO/releases/tag/$latest); \`develop\` is based on $based_on.

$result

Next: \`git fetch upstream\`, rebase conflicting branches, \`fork/rebuild-develop.sh --push\`, test in the vault, then \`fork/release.sh\` (fork version ${latest%.*}.$(( ${latest##*.} * 100 + 1 )))."
fi

if ((${#findings[@]})); then printf '%s\n' "${findings[@]}" | jq -s .; else echo "[]"; fi
