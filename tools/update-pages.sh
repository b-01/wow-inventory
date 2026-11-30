#!/usr/bin/env bash
# Updates the test site. GitHub Pages serves branch gh-pages, which holds only what the site needs
# to run: index.html, css/ and js/ from main, and an empty .nojekyll so that Pages serves the files
# as they are instead of building them with Jekyll. Tests, tools and docs stay on main, and so does
# js/types.js: it only holds JSDoc types, and the browser never loads it.
#
# The new commit goes on top of gh-pages, so the push needs no force. The working tree and the
# checked-out branch are left alone. Run it from anywhere in the repo, with main checked out or not.
set -euo pipefail

SITE_FILES=(index.html css js)
LEFT_OUT=(js/types.js)
SOURCE=main
PAGES=gh-pages

if [ "$(git branch --show-current)" = "$PAGES" ]; then
  echo "Switch away from $PAGES first: its checked-out files would no longer match it." >&2
  exit 1
fi
if [ "$(git ls-tree "$SOURCE" -- "${SITE_FILES[@]}" | wc -l)" -ne "${#SITE_FILES[@]}" ]; then
  echo "$SOURCE doesn't have all of: ${SITE_FILES[*]}" >&2
  exit 1
fi

# The tree is built in a separate index file, so the repo's own index isn't touched.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export GIT_INDEX_FILE="$work/index"
git read-tree --empty
git ls-tree -r "$SOURCE" -- "${SITE_FILES[@]}" | git update-index --index-info
git update-index --force-remove -- "${LEFT_OUT[@]}"
git update-index --add --cacheinfo "100644,$(git hash-object -w --stdin </dev/null),.nojekyll"
tree=$(git write-tree)
unset GIT_INDEX_FILE

old=$(git rev-parse "$PAGES")
if [ "$tree" = "$(git rev-parse "$PAGES^{tree}")" ]; then
  echo "$PAGES already has the site files of $SOURCE."
else
  source_commit=$(git rev-parse --short "$SOURCE")
  new=$(git commit-tree "$tree" -p "$old" -m "chore: publish the site files of main $source_commit")
  # Only moves the branch if nothing else moved it meanwhile.
  git update-ref "refs/heads/$PAGES" "$new" "$old"
  echo "$PAGES now has the site files of $SOURCE $source_commit."
fi

git push origin "$PAGES"
