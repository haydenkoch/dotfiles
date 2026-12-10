#!/bin/sh
# Mirror each "127.0.0.1 <name>" line of Portless's managed /etc/hosts block as "::1 <name>" in a block of
# our own just before it. A .local name with no IPv6 entry makes macOS wait 5 s for an mDNS AAAA answer.
# Portless (0.15.6) writes only 127.0.0.1 lines and rewrites its block on every route change, so this runs
# from a LaunchDaemon that watches /etc/hosts (docs/decisions/0008). Nothing outside our block changes;
# when the Portless block is gone, ours goes too. Running it twice changes nothing.
# Portless rewrites the file in place without a lock, and writes its whole state each time. launchd drops
# WatchPaths events that arrive while this job runs, so the script does not exit until the file has held
# still and is in sync. Each replacement is a rename (readers never see a half-written file), made only if
# the file still holds what was read; a Portless write that lands on the replaced file is mirrored next.
# A write in the last few milliseconds before exit is caught by the next periodic run.
# Usage: sync.sh [hosts-file]   (default /etc/hosts; pass a copy to test)
set -eu
export LC_ALL=C
HOSTS="${1:-/etc/hosts}"
S='# local-ipv6-start (mirrors the portless block; written by portless-ipv6 sync.sh)'
E='# local-ipv6-end'
dir=$(cd "$(dirname "$HOSTS")" && pwd -P)
real="$dir/$(basename "$HOSTS")"
[ -f "$real" ] && [ ! -L "$real" ] || { echo "portless-ipv6: $real is not a regular file" >&2; exit 1; }
work=$(mktemp -d "${TMPDIR:-/tmp}/portless-ipv6.XXXXXX")
pfx="$dir/.hosts.portless-ipv6.$$."   # staged copies and held links; the EXIT trap removes them all
trap 'rm -rf "$work"; rm -f "$pfx"*' EXIT
trap 'exit 1' HUP INT TERM

log() { echo "$(date '+%F %T') portless-ipv6: $*"; }
check() {  # check FILE: awk passes it through unchanged, it has a localhost line, and each marker pair
           # appears at most once, in order, unnested
  awk '{ print }' "$1" | cmp -s - "$1" || return 1
  awk -v S="$S" -v E="$E" '
    /^127\.0\.0\.1[ \t]+localhost([ \t]|$)/ { lh = 1 }
    $0 == "# portless-start" { if (p || l || ps) bad = 1; p = 1; ps = 1; next }
    $0 == "# portless-end"   { if (!p) bad = 1; p = 0; next }
    $0 == S                  { if (p || l || ls) bad = 1; l = 1; ls = 1; next }
    $0 == E                  { if (!l) bad = 1; l = 0; next }
    END { exit (lh && !bad && !p && !l) ? 0 : 1 }' "$1"
}
# strip: the file without our block and the blank line after it
strip='$0==S{skip=1;next} skip&&$0==E{skip=0;after=1;next} skip{next} after&&$0==""{after=0;next} {after=0;print}'
build() {  # build SRC OUT: SRC with our block rebuilt from its Portless block; fails if anything else would change
  awk -v S="$S" -v E="$E" "$strip" "$1" > "$work/stripped"
  awk -v S="$S" -v E="$E" '
    FNR==NR { if ($0=="# portless-start") {p=1; next}
              if ($0=="# portless-end") {p=0; next}
              if (p && NF==2 && $1=="127.0.0.1" && $2 ~ /^[A-Za-z0-9][A-Za-z0-9.-]*$/) n[++c]=$2
              next }
    $0=="# portless-start" && !done { if (c) { print S; for (i=1;i<=c;i++) print "::1 " n[i]; print E; print "" } done=1 }
    { print }' "$work/stripped" "$work/stripped" > "$2"
  check "$2" && awk -v S="$S" -v E="$E" "$strip" "$2" | cmp -s - "$work/stripped"
}
settled() {  # settled FILE: copy FILE to $work/src once it has not changed for a second
  tries=0
  until cp "$1" "$work/src" && sleep 1 && cmp -s "$1" "$work/src"; do
    tries=$((tries + 1))
    [ "$tries" -lt 10 ] || { echo "portless-ipv6: $1 still changing after 10 s; leaving it for the next run" >&2; exit 1; }
  done
}
# src: the write to mirror; exp: what the file holds; want: its inode, mtime and size, when src is not its content
observe() { settled "$real"; cp "$work/src" "$work/exp"; want=; }
unchanged() {  # unchanged FILE: FILE holds the bytes in exp and, when want is set, has not been written since
  cmp -s "$1" "$work/exp" && { [ -z "$want" ] || [ "$(stat -f '%i %Fm %z' "$1")" = "$want" ]; }
}
stage() {  # stage FILE: copy FILE next to the hosts file with its mode and owner; prints the copy's path
  t=$(mktemp "${pfx}XXXXXX")
  cat "$1" > "$t"
  chmod "$(stat -f %Lp "$real")" "$t"
  chown "$(stat -f %u:%g "$real")" "$t"
  echo "$t"
}

observe
round=0
while :; do
  round=$((round + 1))
  [ "$round" -le 10 ] || { echo "portless-ipv6: still racing after 10 rounds; leaving it for the next run" >&2; exit 1; }
  # Neither block anywhere: nothing to mirror or remove.
  grep -qxF -e '# portless-start' -e "$S" "$work/src" "$work/exp" || exit 0
  check "$work/src" || { echo "portless-ipv6: unusual bytes, no localhost line or unexpected markers in $real; not touching it" >&2; exit 1; }
  build "$work/src" "$work/new" \
    || { echo "portless-ipv6: rewrite would change lines outside our block; not touching $real" >&2; exit 1; }
  cmp -s "$work/new" "$work/exp" && exit 0   # in sync
  new=$(stage "$work/new")
  held="$new.held"
  ln "$real" "$held"                         # keep the file being replaced, to see late writes to it
  if ! unchanged "$held"; then rm -f "$new" "$held"; observe; continue; fi   # changed since read
  meta=$(stat -f '%i %Fm %z' "$new")         # the rename keeps these; only a later write changes them
  mv -f "$new" "$real"
  log "wrote $(awk -v S="$S" -v E="$E" '$0==S{f=1;next} $0==E{f=0} f' "$work/new" | wc -l | tr -d ' ') ::1 lines"
  sleep 1
  if [ "$(stat -f '%i %Fm %z' "$real")" != "$meta" ] || ! cmp -s "$real" "$work/new"; then
    rm -f "$held"; observe; continue         # a newer write replaced ours; mirror that one
  fi
  if ! unchanged "$held"; then               # a write landed on the replaced file, and nothing newer followed
    log "a Portless write raced this one; mirroring it"
    settled "$held"; cp "$work/new" "$work/exp"; want=$meta; rm -f "$held"; continue
  fi
  exit 0
done
