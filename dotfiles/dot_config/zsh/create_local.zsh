# Machine-local shell integrations.
# chezmoi creates this file only when missing and never overwrites it.

(( $+commands[zed] )) && alias code='zed'

if (( $+commands[pi] )); then
  alias p='pi'
  alias pic='pi --continue'
  alias pir='pi --resume'
fi

if [[ -d "${HOME}/.docker/completions" ]]; then
  fpath=("${HOME}/.docker/completions" $fpath)
fi

if [[ -d "${HOME}/.lmstudio/bin" ]]; then
  path=("${HOME}/.lmstudio/bin" $path)
  typeset -U path
fi
