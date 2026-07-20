if (( $+widgets[atuin-up-search] )); then
  bindkey -M emacs '^[[A' atuin-up-search
  bindkey -M emacs '^[OA'  atuin-up-search
  bindkey -M viins '^[[A' atuin-up-search-viins
  bindkey -M viins '^[OA'  atuin-up-search-viins
  bindkey -M vicmd '^[[A' atuin-up-search-vicmd
  bindkey -M vicmd '^[OA'  atuin-up-search-vicmd
fi
