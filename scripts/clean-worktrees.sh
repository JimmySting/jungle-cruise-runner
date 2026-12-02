#!/usr/bin/env bash
# Remove git worktrees that are no longer in use.
#
# A worktree is removed only when it has no modified, untracked, or ignored
# files (other than regenerable output and a local .claude/launch.json) AND
# one of these is true:
#   - its branch (or the upstream branch it pushes to, if named differently)
#     has a PR merged into main and the worktree adds nothing to that PR's
#     head (merging it in would change no files; we squash-merge and rebase,
#     so ancestry alone can't tell), or
#   - its HEAD is already contained in origin/main (no unique commits) and it
#     has been idle for at least --min-age hours (protects freshly created
#     worktrees that a running session hasn't committed to yet), or
#   - its HEAD is exactly the tip of the origin branch it pushes to and it has
#     been idle for at least --min-age hours (work lives on origin, e.g. a
#     research branch never PR'd). The local branch is always kept here.
#
# Never touched: the main checkout, the worktree you run this from, locked
# worktrees, and worktrees whose directory is missing. The local branch is
# deleted along with the worktree unless --keep-branches is given. Remote
# branches are never touched.
#
# Dry run by default. Pass --yes to actually remove.
#
# Usage: pnpm worktrees:clean [--yes] [--keep-branches] [--min-age HOURS]

set -euo pipefail

apply=false
keep_branches=false
min_age_hours=24

while [[ $# -gt 0 ]]; do
  case "$1" in
    -y | --yes) apply=true ;;
    --keep-branches) keep_branches=true ;;
    --min-age)
      min_age_hours="${2:?--min-age needs a number of hours}"
      shift
      ;;
    -h | --help)
      sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $1 (try --help)" >&2
      exit 2
      ;;
  esac
  shift
done

if ! [[ "$min_age_hours" =~ ^[0-9]+$ ]]; then
  echo "--min-age must be a whole number of hours, got: $min_age_hours" >&2
  exit 2
fi

# Untracked or ignored paths that are safe to delete with a worktree:
# installed deps, build, test and art:preview output, caches, and a local
# .claude/launch.json (main tracks its own; worktrees branched before that
# carry an untracked copy). Anything else (music/wav/ exports,
# .claude/settings.local.json, new source files) keeps the worktree.
regenerable='(^|/)(node_modules|dist|playwright-report|test-results|coverage|\.vite|\.eslintcache|art/preview)(/|$)|(^|/)\.DS_Store$|\.log$|\.tsbuildinfo$|^\.claude/launch\.json$'

# The main checkout is always the first entry.
main_checkout="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
current="$(git rev-parse --show-toplevel)"
cd "$main_checkout"

echo "Fetching origin..."
git fetch --quiet --prune origin

# branch<TAB>state<TAB>headOid<TAB>number for PRs into main, newest first.
# Empty if gh is unavailable.
pr_limit=1000
pr_table=""
if command -v gh >/dev/null 2>&1; then
  if pr_table="$(gh pr list --state all --base main --limit "$pr_limit" \
    --json headRefName,state,headRefOid,number \
    --jq '.[] | [.headRefName, .state, .headRefOid, (.number | tostring)] | @tsv' 2>/dev/null)"; then
    if [[ "$(grep -c . <<<"$pr_table")" -ge "$pr_limit" ]]; then
      echo "warning: hit the $pr_limit PR limit; older merged PRs won't be detected." >&2
    fi
  else
    echo "warning: gh pr list failed; only worktrees with no unique commits will be removed." >&2
    pr_table=""
  fi
else
  echo "warning: gh not found; only worktrees with no unique commits will be removed." >&2
fi

now="$(date +%s)"
min_age_secs=$((min_age_hours * 3600))
removed=0
kept=0
label=""

keep() {
  printf '  keep    %s: %s\n' "$label" "$1"
  kept=$((kept + 1))
}

# Parse `git worktree list --porcelain` into one record per worktree.
# Fields are separated by \037 (not tab) so an empty branch field survives `read`.
records="$(git worktree list --porcelain | awk '
  /^worktree / { path = substr($0, 10); branch = ""; flag = "" }
  /^branch /   { branch = substr($0, 8); sub("^refs/heads/", "", branch) }
  /^locked/    { flag = "locked" }
  /^prunable/  { if (flag == "") flag = "prunable" }
  /^$/         { if (path != "") print path "\037" branch "\037" flag; path = "" }
  END          { if (path != "") print path "\037" branch "\037" flag }
')"

while IFS=$'\037' read -r path branch flag; do
  [[ -z "$path" ]] && continue
  [[ "$path" == "$main_checkout" ]] && continue

  label="${path#"$main_checkout"/}"
  if [[ -n "$branch" ]]; then label="$label [$branch]"; else label="$label [detached]"; fi

  if [[ "$path" == "$current" ]]; then keep "current worktree"; continue; fi
  if [[ "$flag" == locked ]]; then keep "locked"; continue; fi
  if [[ "$flag" == prunable || ! -d "$path" ]]; then keep "directory missing"; continue; fi

  if ! status="$(git -C "$path" status --porcelain --ignored 2>/dev/null)"; then
    keep "git status failed"
    continue
  fi
  if grep -Ev '^(!!|\?\?) ' <<<"$status" | grep -q .; then
    keep "uncommitted changes"
    continue
  fi
  untracked="$(sed -n 's/^?? //p' <<<"$status" | grep -Ev "$regenerable" || true)"
  if [[ -n "$untracked" ]]; then
    keep "untracked files: $(tr '\n' ' ' <<<"$untracked")"
    continue
  fi
  precious="$(sed -n 's/^!! //p' <<<"$status" | grep -Ev "$regenerable" || true)"
  if [[ -n "$precious" ]]; then
    keep "ignored files would be lost: $(tr '\n' ' ' <<<"$precious")"
    continue
  fi

  if ! head="$(git -C "$path" rev-parse --verify --quiet HEAD)"; then
    keep "no HEAD commit"
    continue
  fi
  reason=""
  keep_branch="$keep_branches"

  # %gd with --date=unix prints HEAD@{<time the reflog entry was written>}.
  last_used="$(git -C "$path" log -g -1 --date=unix --format=%gd HEAD 2>/dev/null |
    sed -n 's/.*@{\([0-9][0-9]*\)}.*/\1/p')"
  # Some worktrees are created without a reflog; HEAD's mtime in the
  # worktree's git dir is the last checkout or commit instead.
  if [[ -z "$last_used" ]]; then
    git_dir="$(git -C "$path" rev-parse --absolute-git-dir)"
    last_used="$(stat -f %m "$git_dir/HEAD" 2>/dev/null || stat -c %Y "$git_dir/HEAD" 2>/dev/null || true)"
  fi
  idle=false
  [[ -n "$last_used" ]] && ((now - last_used >= min_age_secs)) && idle=true

  # The branch this one pushes to, which can have a different name (e.g. a
  # claude/<worktree> branch pushed as feat/<issue>-<slug>). Fall back to
  # the local name if no upstream.
  pr_branch=""
  if [[ -n "$branch" ]]; then
    pr_branch="$(git config --get "branch.$branch.merge" 2>/dev/null || true)"
    pr_branch="${pr_branch#refs/heads/}"
    [[ -z "$pr_branch" ]] && pr_branch="$branch"
  fi

  if [[ -n "$pr_branch" && -n "$pr_table" ]]; then
    pr_line="$(awk -F'\t' -v b="$pr_branch" '$1 == b { print; exit }' <<<"$pr_table")"
    if [[ -n "$pr_line" ]]; then
      IFS=$'\t' read -r _ pr_state pr_head pr_number <<<"$pr_line"
      if [[ "$pr_state" == MERGED ]]; then
        if ! git cat-file -e "$pr_head^{commit}" 2>/dev/null; then
          git fetch --quiet origin "pull/$pr_number/head" 2>/dev/null || true
        fi
        # Merging HEAD into the PR head leaves its tree unchanged when the
        # worktree adds nothing, even if the PR was rebased before merging.
        if merged_tree="$(git merge-tree --write-tree "$pr_head" "$head" 2>/dev/null)" &&
          [[ "$merged_tree" == "$(git rev-parse "$pr_head^{tree}")" ]]; then
          reason="PR #$pr_number merged"
        elif git cat-file -e "$pr_head^{commit}" 2>/dev/null; then
          keep "PR #$pr_number merged, but worktree has newer commits"
          continue
        fi
        # PR head unavailable: fall through to the origin/main check.
      fi
    fi
  fi

  if [[ -z "$reason" ]] && git merge-base --is-ancestor "$head" origin/main 2>/dev/null; then
    if [[ -z "$last_used" ]]; then
      keep "no commits yet, and can't tell when it was last used"
      continue
    fi
    if [[ "$idle" == false ]]; then
      keep "no commits yet, but used in the last ${min_age_hours}h"
      continue
    fi
    reason="no commits beyond origin/main"
  fi

  if [[ -z "$reason" && -n "$pr_branch" ]] &&
    [[ "$(git rev-parse --verify --quiet "refs/remotes/origin/$pr_branch" || true)" == "$head" ]]; then
    if [[ "$idle" == false ]]; then
      keep "pushed to origin/$pr_branch, but used in the last ${min_age_hours}h"
      continue
    fi
    reason="unmerged, but pushed to origin/$pr_branch (keeping local branch)"
    keep_branch=true
  fi

  if [[ -z "$reason" ]]; then
    keep "has unmerged commits"
    continue
  fi

  if [[ "$apply" == true ]]; then
    # --force: untracked files were checked above and are all disposable.
    if git worktree remove --force "$path"; then
      printf '  removed %s: %s\n' "$label" "$reason"
      if [[ -n "$branch" && "$keep_branch" == false ]]; then
        if git branch -D --quiet "$branch"; then
          printf '          deleted branch %s\n' "$branch"
        else
          printf '          could not delete branch %s\n' "$branch" >&2
        fi
      fi
      removed=$((removed + 1))
    else
      keep "git worktree remove failed"
    fi
  else
    printf '  remove  %s: %s\n' "$label" "$reason"
    removed=$((removed + 1))
  fi
done <<<"$records"

echo
if [[ "$apply" == true ]]; then
  echo "Removed $removed, kept $kept."
else
  echo "Would remove $removed, keep $kept. Dry run; rerun with --yes to remove."
fi
