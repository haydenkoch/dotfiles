# Project secrets

Use 1Password as the source of truth for credentials. Each project keeps only a
`secrets.refs` file containing variable names and `op://` references. Add names,
never secret values, to `.env.example`; keep real `.env` files ignored and out of
Git. Import existing local values into the right 1Password item manually, then
replace the local file with references. The runner never reads `.env` files.

Create separate vaults or items for development and production, and keep personal
and IFS/language project access separate. Grant each person or service account
only the vault access that project needs. Do not put production credentials in a
general development vault. Keep plaintext local files out of Git with patterns
such as these, while retaining the example template:

```gitignore
.env
.env.*
!.env.example
```

Copy `secrets.refs.example` to `secrets.refs`, then replace its example references
with references to items and fields that exist in your 1Password account. These
references contain no credential values and can be shared with project members.
Validate without authenticating or reading secret values:

```sh
scripts/project-secrets --check .
```

Run a project command with the referenced values injected only into that process:

```sh
scripts/project-secrets . -- npm run dev
```

Use the project’s documented command. If its runtime is selected by mise, run
mise explicitly inside the secret-aware command, for example
`scripts/project-secrets . -- mise exec -- npm run dev`. The runner does not
guess a project’s language, runtime, or package manager. Review the 1Password CLI
prompt and sign in through your normal 1Password workflow when needed.

The runner accepts only literal alphanumeric, dot, underscore, and hyphen path
segments, so references cannot use 1Password variable expansion. It rejects
malformed refs, duplicate names, symlinked refs files, plaintext values, shells,
common environment dumpers, and coding-agent commands, including those wrapped
with `mise exec --`. Before each run it requires an interactive `yes` after
showing variable names, vault/item identifiers, and the command. It passes only
basic runtime settings (`HOME`, `PATH`, `TMPDIR`, `USER`, `LOGNAME`, `LANG`) to
`op` and the application; other inherited environment variables are omitted.

Review both the references and the project's code before confirming. This is
defense in depth: any application receiving a secret can still disclose it, so
run only code you trust and keep injected commands narrow. The runner never
prints reference lines or resolved values.

Use SOPS with age only when a project has a clear need to version encrypted
configuration. Keep age private keys outside Git and share them through an
approved 1Password item or another managed channel. SOPS adds key lifecycle and
recovery work; it is optional and does not replace 1Password for normal local
development. A Vault service is unnecessary for this workflow.

References: [1Password CLI `op run`](https://www.1password.dev/cli/reference/commands/run),
[1Password service accounts](https://www.1password.dev/service-accounts), and
[SOPS](https://getsops.io/docs/).
