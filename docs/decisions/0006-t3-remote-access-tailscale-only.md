# 0006: T3 Code remote access is Tailscale only

Status: accepted, 2026-10-08

## Context

T3 Code was reachable through Cloudflare tunnels as well as Tailscale. Each
public tunnel is another way into a tool that can run commands on this Mac.

## Decision

T3 Code listens on 127.0.0.1:3773 and is reached from other devices only
through `tailscale serve`, which is tailnet-only. T3's Cloudflare tunnels
are turned off. The Knowledge Basket tunnel (port 13773) is a separate service
and stays.

Pending as of 2026-10-08: `tailscale serve` is set up, but T3's
`serverExposureMode` is still `network-accessible`, so T3 listens on
`*:3773` and runs a `cloudflared` child. Switch T3 to local-only in its
settings and restart it to finish.

## Consequences

Devices outside the tailnet cannot reach T3. After a T3 update, check that it
still binds to localhost and that no `cloudflared` child is running.
