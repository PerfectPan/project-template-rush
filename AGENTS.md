# Agent Guidelines

This repository is intended to become a maintainable, publishable project. Treat every change as if it may be reviewed, packaged, indexed, and installed by users.

## Working Rules

- Keep changes scoped to the user request and nearby code.
- Prefer existing project patterns over new abstractions.
- Do not commit local config, credentials, generated logs, temporary workspaces, build artifacts, or machine-specific paths.
- Do not add private tokens, internal hostnames, private repository names, or personal filesystem paths.
- Use `rg` for searches when available.
- Update tests and documentation when behavior changes.

## Project-Specific Commands

This is a Rush + pnpm TypeScript monorepo. Rush pins its own version and pnpm in `rush.json`; the root
`package.json` only holds shortcuts that call `common/scripts/install-run-rush.js`, so `npm run <script>` works
without a global Rush or pnpm install. Node comes from `.node-version`.

```bash
# Install local Git hooks (pre-commit repository checks, pre-push blocks direct pushes to main):
./scripts/install-git-hooks.sh

# Install dependencies from the committed lockfile (CI does the same):
node common/scripts/install-run-rush.js install

# After adding or changing a dependency in any package.json:
node common/scripts/install-run-rush.js update

# Aggregate gate: format:check, build, lint, typecheck, test, duplicates, knip, knip:production:
npm run check

# Individual gates (Rush bulk commands run in every project):
npm run format        # or format:check
npm run build
npm run lint          # vp lint: oxlint with type-aware rules and TypeScript diagnostics
npm run typecheck
npm run test

# Workspace-wide gates (Rush global commands backed by scripts/package.json):
npm run duplicates          # jscpd exact-duplicate gate (zero threshold)
npm run duplicates:audit    # renamed/AST-similar duplicate audit written to tmp/duplicates-audit
npm run knip                # unused files, exports, and dependencies (default analysis)
npm run knip:production     # unused files, exports, and dependencies (production analysis)

# Record a release note for changed packages, then verify one exists (CI runs the verify step on PRs):
npm run change
npm run change:verify

# Release identity check and publish dry run (never add --publish locally):
npm run release:check -- vX.Y.Z --repository OWNER/REPO
npm run publish:dry-run

# Repository, PR/MR title and description checks:
gh repo-checks repository
gh repo-checks pr-title "docs: update project template"
gh repo-checks pr-body pr-body.md

# GitHub repository setup dry run:
gh repo-checks protect --repo OWNER/REPO
```

Rush projects are listed in `rush.json`. Publishable packages live under `packages/` and join the `main` version
policy; `scripts/` is the private `repo-scripts` project for repository automation written in TypeScript and run
directly by Node, and also hosts the workspace-wide `jscpd` and `knip` devDependencies and scripts. Every project
defines the `build`, `lint`, `typecheck`, `test`, `format` and `format:check` scripts that the Rush bulk commands
call; `duplicates`, `duplicates:audit`, `knip` and `knip:production` are Rush global commands in
`common/config/rush/command-line.json` that run against the repository root. `docs/development/release.md` is the
release runbook.

Do not claim implementation work is complete until the relevant commands pass, or until skipped commands are explained with concrete blockers.

## Development Workflow

For non-trivial changes:

1. Understand the requested behavior, affected domain concepts, ownership boundaries, and data flow.
2. Check the Change Design Gate in `CONTRIBUTING.md`. Bugfixes and routine changes need only a clear PR/MR summary and validation. For larger changes that meet the gate, write or review the active Plan in `docs/plans/` before implementing, and do not start a Plan that is blocked on an unresolved decision.
3. Keep the implementation scoped to the task and nearby code.
4. Update tests and documentation when behavior, public contracts, or workflow expectations change.
5. Ensure local Git hooks are installed for the checkout when practical.
6. Run repository checks, title checks, and project-specific validation gates.
7. For a newly created GitHub repository, configure branch protection with `gh repo-checks protect --repo OWNER/REPO --check check --apply` (add `--approvals 0` for a single maintainer) using an admin-authorized account.
8. If this change completes an active Plan, retire it in the final PR/MR per [`docs/AGENTS.md` §4](docs/AGENTS.md#4-retiring-a-plan).
9. Open or update the PR/MR with a summary of what changed and why, the exact validation and skipped gates, and any risks.

## Releases

- A PR that changes a published package's source, manifest or build config, or the Rush lockfile, includes a Rush
  change file under `common/changes/`. Create it with `npm run change`; when Rush reports nothing to do (for
  example a lockfile-only change), use `node scripts/release-intent.ts add --type <major|minor|patch|none> --message "<text>"`.
- Never bump versions, edit `CHANGELOG.json`/`CHANGELOG.md`, create release tags, or run `rush publish --publish`
  by hand. The `Version Packages` workflow prepares versions, and publishing a GitHub Release runs `publish-npm.yml`.
  Follow `docs/development/release.md`.
- Workspace dependencies between packages use `workspace:*`; pnpm replaces them with exact versions when packing.

## Repository Architecture

- Organize code by domain boundaries, layer boundaries, and test boundaries before mechanical one-file-per-export preferences.
- Put unit tests next to the code they test (for TypeScript, `foo.test.ts` beside `foo.ts`; other languages follow their own convention). Integration tests, which cross modules, run a built artifact, or go through an external boundary such as HTTP or a database, live in the package's `test/` directory, with shared fixtures under `test/fixtures/`.
- Keep domain rules, application services, infrastructure adapters, UI/CLI entrypoints, persistence, and test fixtures separated when those responsibilities exist.
- JavaScript or TypeScript projects take shared lint, format, and `tsconfig` rules from the `PerfectPan/lint-config` repository; see its README. Extend those shared configs instead of copying them. Do not relax shared `@perfectpan/lint-config/vite-plus` rules, raise limits such as `complexity` or `max-lines`, add unapproved overrides, or introduce standalone lint/format configs or unlisted alternate `vite.config.*` files (`scripts/vite-config-policy.test.ts` enforces this via `@perfectpan/lint-config/vite-config-policy`).
- Do not introduce a shared abstraction unless it removes real duplication, clarifies a boundary, or matches an existing project pattern.
- When a file starts mixing multiple responsibilities or layers, split by responsibility rather than by arbitrary size.
- Non-trivial architectural or multi-PR changes use a Plan in `docs/plans/` to record design choices before implementation; routine fixes and localized changes do not.

## Documentation

- Read [`docs/AGENTS.md`](docs/AGENTS.md) before writing non-code knowledge: adding or changing a file under `docs/`, choosing between a doc and a `Why:` comment, or retiring a Plan.
- Keep `README.md` focused on orientation, quick start, and current user-facing behavior.
- Use `CONTRIBUTING.md` for contribution workflow.
- Use `docs/plans/` for active implementation plans while non-trivial work is in flight, and retire completed plans when code lands.
- Record user-facing changes with Rush change files (`npm run change`) in the same PR; do not edit generated changelogs or add a hand-written root `CHANGELOG.md`.
- When behavior, configuration, commands, APIs, deployment, or architecture change, update the relevant docs in the same PR/MR or explain why no docs changed.

## AI Delivery Workflow

When an AI agent completes implementation work:

1. Inspect `git status --short --branch`.
2. Verify generated files, secrets, machine paths, and build artifacts are not staged.
3. Run the required verification gates and record the exact commands.
4. Commit pending changes with a concise conventional commit message.
5. Push the branch and verify the remote head.
6. Create or reuse a GitHub Pull Request when the task is not landing directly on `main`.
7. Include a delivery summary with what changed and why, validation, and remaining risks.

## Review Evidence

- PR/MR titles must be English and follow `type(scope): summary`, including bot-generated release and dependency PRs such as `chore(release): version packages`; use `gh repo-checks pr-title` to verify them.
- PR/MR descriptions must have a Summary (what changed and why) and a Validation section (exact commands and results, skipped gates with reasons); add Risks when there are any. Do not add agent attribution lines such as "Generated with <tool>". Verify the body with `gh repo-checks pr-body` before opening or updating the PR/MR. Bot-opened PRs are exempt from the description check, not the title check.
- If a claim depends on logs, screenshots, package output, deployed behavior, or generated artifacts, attach or link the evidence in the PR/MR.
- Update the PR/MR description after substantial code changes, review-driven revisions, rebases that change behavior, or validation reruns.
- Keep GitHub PR and GitLab MR templates in sync if the project uses both hosting styles.

## Git

- Branch names should be short and descriptive, such as `feat/release-source`.
- Commit messages should be concise and use conventional prefixes when they fit.
- Signed commits are preferred when local git signing is configured.
- Do not rewrite or discard user changes unless explicitly requested.

## Publish Safety Check

Before pushing public-facing or package-facing changes, scan for accidental private references. Adjust globs for the project stack:

```bash
rg --hidden --no-ignore -n "private-token|secret|internal-domain.example|HOME_PATH_PLACEHOLDER" . \
  --glob '!.git/**' \
  --glob '!.omx/**' \
  --glob '!**/node_modules/**' \
  --glob '!common/temp/**' \
  --glob '!**/dist/**' \
  --glob '!/AGENTS.md' \
  --glob '!/CONTRIBUTING.md' \
  --glob '!/SECURITY.md'
```
