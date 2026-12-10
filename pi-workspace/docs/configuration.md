# Configuration

Path: `~/.config/pi-workspace/config.toml` (or `$XDG_CONFIG_HOME/pi-workspace/config.toml`). Missing files use safe defaults.

```toml
database_path = "~/.local/state/pi-workspace/workspace.db"
socket_path = "/tmp/pi-workspace-501/daemon.sock"
log_path = "~/.local/state/pi-workspace/daemon.log"
log_level = "info"
pi_config_path = "~/.pi/agent"
default_model_profile = "Deep"
default_permission_profile = "Safe"
worktree_root = "~/.local/share/pi-workspace/worktrees"

[tmux]
prefix = "piw"
mouse = true

[mouse]
enabled = true
motion = true
drag_resize = true
middle_click_close = true

[profile.Deep]
provider = "openai"
model = "gpt-5.4"
reasoning = "high"
permissions = "Safe"
mode = "code"
writable = true

[process.dev]
command = "pnpm dev"
restart = "on-failure"
```

TOML is merged over defaults and validated by Zod. `config.validate` accepts text without writing it. Project overrides, theme, keybindings, named processes, and model profiles are represented in the schema.
