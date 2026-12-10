# Mouse interactions

The dedicated `ui-model` layer parses incremental xterm SGR reports and converts them to semantic actions. Components do not parse coordinates.

- left click: select/open/focus/toggle
- double click: primary detailed action
- right click: context menu
- wheel: scroll the region under the pointer; Shift-wheel marks horizontal intent
- drag: resize registered panel handles
- middle click: close closable tabs
- outside click: dismiss transient overlays

Activation occurs on release only when movement is at most one cell, preventing text-selection drags from firing actions. Regions include selected, unread, disabled, focus, and z-order metadata. Keyboard equivalents remain available.

The TUI enables `1002` tracking and `1006` SGR encoding, then always disables both on unmount. Kitty supports these modes. In tmux, `set -g mouse on` normally forwards events to applications requesting mouse mode; custom tmux bindings must use `send-keys -M`. If a local binding intercepts a required event, adjust that binding rather than disabling security or scraping terminal output.
