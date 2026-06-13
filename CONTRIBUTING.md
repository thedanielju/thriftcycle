# Contributing

Thanks for your interest in contributing to ThriftCycle. This project is MIT-licensed and built to be understandable by contributors who were not part of the original George Hacks team.

## Ground Rules

- Be respectful. This project follows the [Contributor Covenant](./CODE_OF_CONDUCT.md).
- Open an issue before starting non-trivial work so scope and workflow fit stay aligned.
- Keep each pull request focused on one logical change.
- Do not commit secrets, `.env` files, generated demo assets, or host-specific credentials.

## Getting Started

1. Fork the repository and clone your fork.
2. Follow the [Setup](./README.md#setup) section in the README.
3. Create a branch with a descriptive name such as `feat/station-audit-log` or `fix/dashboard-route-breakdown`.
4. Make the smallest change that solves the issue cleanly.
5. Run the relevant verification commands before opening a PR.

## Verification Expectations

For most frontend or shared-contract changes:

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
```

For backend work, also run targeted tests when the required environment variables are available:

```bash
. .venv/bin/activate
python -m pytest backend/tests -q
```

## Commit Style

Use [Conventional Commits](https://www.conventionalcommits.org/) prefixes so the history stays readable:

- `feat:` for new user-facing capability
- `fix:` for bugs or regressions
- `docs:` for documentation-only changes
- `refactor:` for structure changes without user-facing behavior changes
- `chore:` for maintenance or tooling cleanup

Examples:

- `docs: align README with George Hacks OSS standards`
- `fix: keep route override barcode payload in sync`

## Pull Request Checklist

- [ ] The PR explains what changed and why.
- [ ] The branch is focused on one logical change.
- [ ] No secrets or local environment files are included.
- [ ] README and other docs were updated if behavior or setup changed.
- [ ] Relevant checks were run locally and the results are summarized in the PR.
- [ ] The PR links the issue it closes when applicable.

## Reporting Bugs

Use the **Bug report** issue template and include:

- the exact page or command that failed
- steps to reproduce
- expected behavior
- actual behavior
- browser, OS, Node version, and Python version when relevant

## Suggesting Features

Use the **Feature request** issue template and frame the request in terms of:

- the user
- the workflow problem
- the proposed behavior
- any operational or Goodwill-specific constraints

## Questions

Open a GitHub issue tagged `question`. For conduct or moderation concerns, contact the maintainers through the paths described in [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).
