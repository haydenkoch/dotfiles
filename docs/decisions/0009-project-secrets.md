# 0009: 1Password references for project secrets

- Status: accepted
- Date: 2026-10-10

Use 1Password as the normal source of truth for local project credentials.
`scripts/project-secrets` validates a project's `secrets.refs` and runs an
explicit command through `op run`; it does not read or create plaintext `.env`
files. The file committed to Git contains only `KEY=op://vault/item/field`
references. Project access stays scoped to the appropriate development,
production, personal, or IFS/language vaults.

This implements global decision D-018, which selects 1Password for secrets.
SOPS with age remains an optional format for the uncommon case where encrypted
configuration itself must be versioned. A Vault service is not needed for
individual development projects.
