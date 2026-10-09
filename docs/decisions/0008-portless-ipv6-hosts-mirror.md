# 0008: Mirror Portless hosts entries as ::1 so .local names resolve at once

Status: accepted, 2026-10-09

## Context

Portless (0.15.6) gives each dev site a `*.local` name and writes one
`127.0.0.1 <name>` line per site into a `# portless-start` … `# portless-end`
block in `/etc/hosts`. macOS treats `.local` as multicast DNS. A name with an
IPv4 entry but no IPv6 entry still sends an mDNS AAAA query, and the lookup
waits about 5 s for it to time out. With a `::1 <name>` line as well, the
lookup returns in about 0.01 s. The Portless proxy listens on both 127.0.0.1
and ::1, so either address works.

Portless rewrites its whole block on every route change and on start, and
removes it on stop. It writes the file in place, without a lock. Its only
hosts option is `PORTLESS_SYNC_HOSTS=0`, which turns its hosts writing off
completely.

## Decision

Keep the `.local` names. A root LaunchDaemon, `local.portless-ipv6-hosts`,
watches `/etc/hosts` and runs `modules/launchd/portless-ipv6/sync.sh`
(installed to `/Library/Application Support/portless-ipv6/`). The script keeps
a `# local-ipv6-start` … `# local-ipv6-end` block just before the Portless
block with one `::1 <name>` line per Portless name, and removes it when the
Portless block is gone. It changes no other line, replaces the file by
rename, and mirrors a Portless write that lands during its own.

Pending as of 2026-10-09: `~/finish-cleanup-2026-10-09.sh` installs and loads
the daemon, and has not been run yet.

Rejected: setting `PORTLESS_SYNC_HOSTS=0` and letting the daemon write both
blocks. A broken daemon would then break every `.local` site instead of only
making lookups slow again. Also rejected: moving to `.localhost` or `.test`
names, which would mean changing every project's configuration and links.

## Consequences

If the daemon stops, `.local` sites still work but lookups take 5 s again.
After a Portless upgrade, check that it still uses the same block markers and
writes only `127.0.0.1` lines; if it starts writing `::1` lines itself, remove
the daemon. To remove it:

    sudo launchctl bootout system/local.portless-ipv6-hosts
    sudo rm /Library/LaunchDaemons/local.portless-ipv6-hosts.plist
    sudo rm -r "/Library/Application Support/portless-ipv6"
    sudo sed -i '' '/^# local-ipv6-start/,/^# local-ipv6-end/d' /etc/hosts
