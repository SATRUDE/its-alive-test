#!/bin/sh
# After a session: list or remove everyone the join page added to the repository.
#   tools/collaborators.sh list   [--live]
#   tools/collaborators.sh remove [--live]   removes collaborators and cancels open invites
# Uses your own GitHub login (gh). The owner is never removed.
set -e
REPO=SATRUDE/its-alive-test
[ "$2" = "--live" ] && REPO=SATRUDE/its-alive
OWNER=SATRUDE
people=$(gh api "repos/$REPO/collaborators?affiliation=direct&per_page=100" --paginate -q '.[].login' | grep -vix "$OWNER" || true)
invites=$(gh api "repos/$REPO/invitations?per_page=100" --paginate -q '.[] | "\(.id) \(.invitee.login)"' || true)
case "$1" in
  list)
    echo "$REPO collaborators:"; echo "${people:-  (none)}" | sed 's/^/  /'
    echo "Open invites:"; echo "${invites:-  (none)}" | sed 's/^/  /' ;;
  remove)
    for p in $people; do gh api -X DELETE "repos/$REPO/collaborators/$p" && echo "Removed $p"; done
    echo "$invites" | while read -r id who; do [ -n "$id" ] && gh api -X DELETE "repos/$REPO/invitations/$id" && echo "Cancelled invite for $who"; done
    echo "Done." ;;
  *) echo "Use: tools/collaborators.sh list|remove [--live]" ;;
esac
