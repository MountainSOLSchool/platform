# Development Workflow

This document describes the development workflow, git practices, and deployment process for the Mountain SOL platform.

## GitHub Codespaces (Mobile Development)

The repository is configured for GitHub Codespaces, enabling development from any device including mobile phones/tablets via Termius.

### Setup Files

- `.devcontainer/devcontainer.json` - Container configuration
- `.devcontainer/scripts/init-codespace.sh` - Auto-init script (runs on start)
- `.devcontainer/scripts/ssh-tunnel.sh` - Manual SSH tunnel helper

### Required Secrets

Add these in **Repo → Settings → Secrets and variables → Codespaces**:

| Secret | Purpose | How to Generate |
|--------|---------|-----------------|
| `GOOGLE_APPLICATION_CREDENTIALS_JSON` | Firebase service account (base64) | See below |
| `NGROK_AUTHTOKEN` | SSH tunnel for Termius | https://dashboard.ngrok.com |
| `SSH_PASSWORD` | Termius login password | Choose any password |

**Generating Firebase service account secret:**
1. Go to [Firebase Console](https://console.firebase.google.com) → Project Settings → Service accounts
2. Click **Generate new private key** → Download JSON
3. Base64 encode: `base64 -i ~/Downloads/your-key.json | pbcopy` (Mac)
4. Paste as the `GOOGLE_APPLICATION_CREDENTIALS_JSON` secret value

### Creating a Codespace

1. Go to repo on GitHub
2. Click **Code → Codespaces → Create codespace**
3. Wait for container build (~3-5 min first time)
4. Init script runs automatically, configuring Firebase and SSH

### Connecting from Termius (Mobile)

1. In Codespace terminal: `ngrok tcp 2222`
2. Note the host and port (e.g., `4.tcp.ngrok.io:12345`)
3. In Termius, create host with:
   - **Hostname**: `4.tcp.ngrok.io`
   - **Port**: `12345`
   - **Username**: `node`
   - **Password**: (your `SSH_PASSWORD` secret)

### Starting Development Servers

Run the `dev` command to start everything:
```bash
dev
```

This starts:
1. **Firebase Functions** on port 5001 (connects to remote Firestore/Auth)
2. **Angular app** on port 4200 (connects to local Functions)
3. Outputs the Safari URL

**Architecture**:
```
Phone Safari → Angular (4200) → Local Functions (5001) → Remote Firebase (Firestore, Auth)
```

### What's Pre-installed

- Node 24, npm
- Firebase CLI, GitHub CLI
- ngrok for SSH tunneling

## Local Development Setup

### Prerequisites

- Node.js 24. `package.json` `engines` is the source of truth (there is no `.nvmrc`); keep these in step with it when it changes:
  - `.github/workflows/*.yml` (`node-version`)
  - `firebase.json` / `firebase.e2e.json` functions `runtime` (`nodejs24`)
  - `apps/functions/project.json` esbuild `target` (`node24`)
  - `.devcontainer/devcontainer.json` image (`javascript-node:24`)
- npm
- Firebase CLI: `npm install -g firebase-tools`
- Java 25 for the Firebase emulators (firebase-tools 16 refuses anything older), managed with [SDKMAN](https://sdkman.io). `.sdkmanrc` pins the version: run `sdk env install` once, then `sdk env` in each new terminal. Keep its major version in step with `java-version` in `.github/workflows/build-check.yml`.
- Git

### Initial Setup

```bash
# Clone repository
git clone <repository-url>
cd platform

# Install dependencies
npm install

# Login to Firebase
firebase login
```

### Environment Configuration

The project uses environment-specific configuration:

- `.env.dev` - Development environment
- `.env.prod` - Production environment

These files are gitignored and contain sensitive configuration.

## Development Servers

### Frontend Development

```bash
# Serve Angular enrollment portal with hot reload
npx nx run enrollment-portal:serve:development
# Opens at http://localhost:4200

# Serve Next.js student portal with hot reload
npx nx run student-portal:serve:development
# Opens at http://localhost:4201
```

### Firebase Emulators

```bash
# Start all emulators
firebase emulators:start

# Start specific emulators
firebase emulators:start --only functions,firestore
```

**Emulator UI**: http://localhost:4000

**Available Emulators**:
- Functions: http://localhost:5001
- Firestore: http://localhost:8080
- Authentication: http://localhost:9099
- Storage: http://localhost:9199

### Full Stack Development

Run both simultaneously in separate terminals:

```bash
# Terminal 1: Firebase Functions
npx nx run functions:serve:development

# Terminal 2: Angular App
npx nx run enrollment-portal:serve:development
```

Alternatively, use Firebase emulators for functions:

```bash
# Terminal 1
firebase emulators:start

# Terminal 2
npx nx run enrollment-portal:serve:development
```

Configure Angular to use emulators in development.

## Code Quality Tools

### Linting

```bash
# Lint all projects
nx lint

# Lint specific project
nx lint enrollment-portal

# Lint with auto-fix
nx lint enrollment-portal --fix
```

ESLint 9 uses flat config (`eslint.config.mjs`). Unlike the old `.eslintrc.json` cascade, ESLint only looks up the config from the **current directory**, not per file. `nx lint` passes each project's own config explicitly, so always lint through Nx. A bare `npx eslint <file>` from the repo root uses only the root config, which misses project rules (selector prefixes, React/Angular presets). If you must call ESLint directly, pass `--config <project>/eslint.config.mjs`.

### Formatting

```bash
# Format all files
npm run format

# Check formatting
npm run format:check
```

The project uses Prettier with configuration in `.prettierrc`.

### Pre-commit Hooks

Husky 9 and lint-staged 17 run on commit. `npm install` runs the `prepare` script (`is-ci || husky || true`), which points git's `core.hooksPath` at `.husky/_`. The hook (`.husky/pre-commit`) runs lint-staged with the rules in `lint-staged.config.js`: `npm run typecheck`, and `nx format:write` plus `nx affected:lint` on staged files under `apps/`, `libs/` and `tools/`.

### Type Checking

`npm run typecheck` checks the whole repo in one pass, in seconds: code, tests, tools and Angular templates (`tsconfig.typecheck.json`). It runs on commit and in the **Build** PR check.

- **Not covered**: the student portal, `libs/react` and the docs site. Next.js type-checks its apps when it builds them.
- **Template errors show up last**: Angular skips templates while other type errors remain.

### Story Tests

`npm run test:stories` opens every Storybook story in a real browser (`vitest.storybook.config.ts`). A story fails if it can't render or breaks an accessibility rule, like a button with no name. It runs in the **Storybook Build & Tests** PR check. Stories live beside their components in `libs/angular/admin/*`, and import from `@storybook/angular-vite`, not `@storybook/angular`; add one and it's tested.

## Usage Counts

The portal sends anonymous counts to GoatCounter: page views by route pattern (staff pages skipped) and one event per enrollment step. There are no cookies or per-person records, and no third-party script is loaded.

- **Service**: `libs/angular/usage-counts/src/lib/usage-count.service.ts`
- **On/off**: `usageCountUrl` in `apps/enrollment-portal/src/environments/`. Empty means off; only production should have a real address.
- **Enrollment events**: `enroll-<step>`, `enroll-<step>-errors` (moved on with something missing), `enroll-resumed`, `enroll-submitted`, `enroll-failed`, `enroll-enrolled`. Adding to an enrollment uses `enroll-add-`. See `enrollment-workflow.component.ts`.
- **Rule**: send fixed names only, never ids, emails, names or typed text. `usage-counts.spec.ts` in the e2e suite enforces the allowed fields.

## Slingshot Offline Mode

`apps/enrollment-portal/src/slingshot/sw.js` lets `/slingshot` work without a signal. It answers only for pages under `/slingshot`, never for enrollment or payment.

- It runs only in optimized builds, so `serve:development` has no offline mode
- Nothing extra to do at release: a phone gets the new version the next time it opens Slingshot with a signal, and open pages keep the version they started with
- Every file in `libs/angular/slingshot/src/assets` must be listed in `offline/files-to-save.ts`; a spec fails if one is missing
- To switch it off, set `IS_ON = false` in `sw.js` and release. Keep the file for a few months, so every phone sees it. Students' videos are stored separately and aren't touched

## Testing

### Unit Tests

```bash
# Test all projects
nx test

# Test specific project
nx test firebase-enrollment-functions-donate

# Test with coverage
nx test --coverage

# Test affected projects only
nx affected:test
```

### Functions Integration Tests

```bash
# Hermetic suite against the emulators (Braintree mocked)
npx nx run functions-integration-tests:test-with-emulators

# Braintree sandbox tier: real sandbox sales from the emulator.
# Needs sandbox creds in the repo-root .secret.local.
npx nx run functions-integration-tests:test-sandbox-with-emulators
```

The sandbox tier lives in `apps/functions-integration-tests/src/sandbox/`, and the hermetic `test` target ignores it. See [Payment Processing → Integration test tiers](./payment-processing.md#integration-test-tiers) for the switch, credentials and the custom-field requirement.

### Running Tests in Watch Mode

```bash
nx test enrollment-portal --watch
```

## Building

### Build Frontend

```bash
# Build for production
nx build enrollment-portal --configuration=production

# Build output: dist/apps/enrollment-portal
# Uses Angular's esbuild builder (@angular/build).
```

### Build Functions

```bash
# Build all functions
nx build functions

# Build specific function library
nx build firebase-enrollment-functions-donate
```

### Build Affected Projects

```bash
# Build only changed projects
nx affected:build

# Dry run to see what would be built
nx affected:build --dry-run
```

## Git Workflow

### Branch Strategy

The project uses a simple branch strategy:

- `main` - Production branch
- Feature branches - Named descriptively

### Commit Messages

Write clear, concise commit messages:

```bash
# Good commit messages
git commit -m "Add donation confirmation email functionality"
git commit -m "Fix error message timing bug in donate component"
git commit -m "Refactor payment collector to use signal-based state"

# Bad commit messages
git commit -m "fixes"
git commit -m "wip"
git commit -m "updates"
```

### Commit Workflow

Standard commit with attribution for AI-assisted changes:

```bash
# Stage changes
git add .

# Commit with co-author attribution
git commit -m "Add full-featured donation page with email receipts

🤖 Generated with [Claude Code](https://claude.com/claude-code)

Co-Authored-By: Claude <noreply@anthropic.com>"
```

**Note**: The repository uses Husky pre-commit hooks that run linting and formatting automatically.

### Pull Requests

When creating pull requests:

1. Create descriptive title
2. Include summary of changes (bullet points)
3. Add test plan (steps to verify)
4. Reference related issues

Example PR description:

```markdown
## Summary
- Add credit card payment support to donation page
- Collect donor information (name, email, address)
- Send automatic email receipts with tax ID
- Enable payment vault for logged-in users

## Test Plan
- [ ] Test anonymous donation with credit card
- [ ] Test anonymous donation with Venmo
- [ ] Test logged-in donation with saved payment method
- [ ] Verify email receipt is sent with correct details
- [ ] Test state/ZIP input validation
```

## Deployment

**Note**: Deployment is automated via GitHub Actions. Push to `main` branch triggers deployments.

### GitHub Actions Workflows

**Deploy on merge**: `.github/workflows/firebase-functions-merge.yml`
- Runs on push to `main`: builds the functions, deploys to dev, runs the e2e tests there, then starts "Release to production"
- Run it by hand on a branch to try that branch out on dev. It stops there, and the next merge puts dev back

**Release to production**: `.github/workflows/release-prod.yml`
- Waits for approval (`firebase-prod` environment), then deploys the build dev tested
- Only the newest version waits. A newer one replaces the older request and includes its changes
- To roll back, run it by hand with an older "Deploy on merge" run ID and `allow_older`. Builds are kept 30 days. For a version from before #411, revert on `main` instead

**Deploy to an environment**: `.github/workflows/deploy-environment.yml`, with its logic in `tools/release.ts` (tests: `npx tsx --test tools/release.spec.ts`)
- Shared by dev and prod. See [What a deploy publishes](#what-a-deploy-publishes)

**Production drift check**: `.github/workflows/deploy-drift.yml`
- Daily; fails when `main` has merges that aren't in production and no release is running or waiting

**Build check**: `.github/workflows/build-check.yml`
- Runs on pull requests
- Validates builds before merge
- `Security Audit` job fails only on high/critical advisories the PR adds (see [Security Advisories](#security-advisories))

**Security autofix**: `.github/workflows/security-autofix.yml`
- Runs daily; fixes advisories already on `main` (see [Security Advisories](#security-advisories))

**Claude review**: `.github/workflows/claude-review.yml`
- Runs on non-draft PRs from this repo; fails only on blockers (see [Claude review](#claude-review))

**Claude**: `.github/workflows/claude.yml`
- `@claude` mentions and the `up-next` label; opens PRs but never merges (see [Claude in GitHub](#claude-in-github))

### Manual Deployment (if needed)

```bash
# Deploy all functions (use with caution)
firebase deploy --only functions

# Deploy specific function
firebase deploy --only functions:donate

# Deploy frontend
firebase deploy --only hosting

# Deploy Firestore indexes
firebase deploy --only firestore:indexes
```

### What a deploy publishes

Each deploy publishes **everything changed since that environment's last finished deploy**, never just the latest merge. GitHub keeps only one waiting run and cancels the rest, so a deploy that looked only at its own merge would lose the changes of cancelled ones (this happened to #407).

- The last deploy is recorded as a GitHub deployment in the `live-dev` or `live-prod` environment. Don't add those by hand.
- The record says `in_progress` until the functions, their check and the portal are all done. If a deploy doesn't finish, the next one publishes every function, because nobody can say which ones it reached.
- Functions read `.env.dev` or `.env.prod` when they're published, so a change to that file publishes every function (`settingsChanged` in `tools/release.ts`). Nx doesn't count it as a change to any of them.
- The check requires each function to be `ACTIVE`, updated since the deploy started, **and** serving its newest Cloud Run revision. `firebase deploy` exits 0 when some updates are rejected, and a revision that fails to start leaves the old code serving while the Functions API still reports `ACTIVE`.
- Functions deploy in batches of 15, at least 2.5 minutes apart, and only the ones that failed are retried.
- Every updated function starts an instance that holds a CPU for about 15 minutes. Production is limited to 88 CPUs (Google declined 200 in December 2026), so a deploy keeps to `instance_budget` and waits for earlier instances to stop. Publishing every function to production takes about 25 minutes.
- A version older than the live one is refused, unless `allow_older` is set.
- Firestore indexes deploy to both projects on every merge, without approval.

**Not covered:** Firestore and Storage rules need a manual deploy. **Don't deploy `firestore.rules` to production yet**: the live rules allow the student portal's direct reads of `paths` and `units`, and the file in the repo doesn't. The student portal deploys itself to production on every merge through Firebase App Hosting, with no approval.

## Security Advisories

`npm audit` is the source of truth (Dependabot is off for this repo). The logic lives in `tools/security-autofix.ts`, with tests in `tools/security-autofix.spec.ts` (`npx tsx --test tools/security-autofix.spec.ts`). Ported from Maple & Spruce's ADR-039.

**On every PR** the `Security Audit` job in `build-check.yml` runs `tools/security-autofix.ts pr-check`. It fails only on high/critical advisories the PR **adds** (when the PR changes the root `package.json`/`package-lock.json`, base and head are both audited and compared). Advisories already on `main` show as warnings, so a CVE published overnight never fails an unrelated PR. A registry outage (exit 3) warns instead of failing.

**Daily** `security-autofix.yml` fixes high/critical advisories on `main`:
1. `npm audit fix --package-lock-only` (in-range updates only, never `--force`).
2. Claude, for what a parent pins: bump the parent within its range, or add an `overrides` entry to the root `package.json`, scoped to the parent when one parent is responsible (`"nx": { "brace-expansion": "^5.0.12" }`). npm allows no comments in `package.json`, so the GHSA id and parent for each new override go in the PR description. Skipped if `CLAUDE_CODE_OAUTH_TOKEN` is not set.
3. The gate (`tools/security-autofix.ts gate`) first refuses to open any PR when the change fixes no advisory or adds one (`gateBlockers`): it discards the manifest changes and fails the run with an `::error`. That is `npm audit fix` churning the lockfile, not a fix (run 44181712900 opened a "Fixed (0)" PR whose lockfile pulled in 9 tar advisories). Otherwise it lets the PR merge itself only when it changes the root manifests and nothing else and moves no package across a major version. A nested package's major change is allowed when its owner moved too (firebase-tools 15.34 -> 15.35 bringing chokidar 4), since that is the owner's own published dependency.
4. It opens a PR labelled `security-autofix`, approves its held `Check builds on PR` run (or dispatches it on the branch) and waits, then approves its held `Claude review` run and waits. GitHub does not count a dispatched run towards a PR's required checks, so the PR's own runs must pass for it to merge. Green, reviewed and gate passed: squash-merge, then dispatch `Deploy on merge` with `promote=true`, which deploys to dev, runs the dev e2e, and **waits for the `firebase-prod` approval** like any merge. Otherwise the PR gets `needs-review` and a comment saying which part failed (checks, review or the merge itself), and the run fails, which emails you.

While an autofix PR is open, later runs make no new fixes and fail with its link, so you get an email every day until it is merged or closed. Everything acts as `GITHUB_TOKEN`, which starts no `pull_request`/`push` runs on its own, so the workflow approves or dispatches CI and dispatches the deploy itself. It needs "Allow GitHub Actions to create and approve pull requests" on.

**Claude token**: `claude setup-token` makes a one-year token that a machine cannot renew. Store it and its expiry date:

```bash
gh secret set CLAUDE_CODE_OAUTH_TOKEN
gh variable set CLAUDE_CODE_OAUTH_TOKEN_EXPIRES --body <today + 1 year, YYYY-MM-DD>
```

The workflow's `token-expiry` job fails (emailing you) from 30 days before that date.

**Accepted advisories**: an advisory we have chosen to live with goes in `ACCEPTED_ADVISORIES` in `tools/security-autofix.ts`, with the install paths it is accepted at and why. Every audit (PR check and daily job) leaves it out only while all its vulnerable copies sit at those paths, so the same advisory anywhere else still counts. Each entry also records `knownPatches`, the advisory's first patched versions when it was accepted (`[]` if none). Remove the entry when its reason goes away. Today:
- GHSA-mrhx-c7xc-m3w5: zod inside nextra (see `"//overrides"` in `package.json`). Patched in 4.6.6, which nextra 4 cannot use.

**Recheck**: the daily workflow's `accepted-advisories` job runs `tools/security-autofix.ts recheck`. For each entry it reads the advisory from the GitHub advisory API and runs `npm audit` with no exceptions. It fails (emailing you) when the advisory lists a patched version not in `knownPatches` (update, then drop the entry, or add the version to `knownPatches` with the reason it cannot be used yet), or when the advisory is withdrawn or no longer reported at any accepted path (delete the entry). A registry or API outage exits 3 and only warns: unknown, never clean.

**Overrides**: root `package.json` `overrides` are security pins. Review them when updating the package that needed them (Nx, firebase-tools, Storybook); remove one when `npm audit` stays clean without it.

## Claude in GitHub

Modelled on Everything Morgantown. Both workflows use `CLAUDE_CODE_OAUTH_TOKEN` (see the token notes in [Security Advisories](#security-advisories)) and pin Claude Code with `CLAUDE_CODE_VERSION`, installed with npm and passed to `anthropics/claude-code-action@v1` as `path_to_claude_code_executable`. Keep that pin in step with `security-autofix.yml`.

### Claude review

`.github/workflows/claude-review.yml` reviews every non-draft PR opened from this repo, including PRs opened by `claude[bot]`. PRs from forks are skipped, because the repo is public and forks get no secrets; those get a human review. A new push cancels the older run.

It's a required check on `main`, along with `Build` and `Firebase Integration Tests`. A skipped review (draft or fork) counts as passed. The daily security-autofix workflow approves its PR's held review itself and won't merge its PR without a pass. A PR that changes `claude-review.yml` can't pass its own review, because the Claude action only runs the version that's on `main`; an admin has to merge it.

It reads the standards from the base branch (so a PR cannot relax its own review): `AGENTS.md` and `ai/angular-patterns.md`, `ai/firebase-patterns.md`, `ai/codebase-structure.md`, `ai/payment-processing.md`, plus correctness and security. When `apps/docs` changes, it also checks the Admin Guide is plain language for non-technical admins with no internals.

Claude writes `PASS` or `BLOCK` to `review-verdict.txt`, which the `Enforce the verdict` step reads, and posts or updates one PR comment marked `<!-- claude-review -->`. The check fails only on blockers:

- A bug or regression.
- A new `any` (no type safety).
- PrimeNG in new code.
- A security problem: secrets, auth or rule mistakes, injection.
- Payments, Firestore/Storage rules, pricing, or family/student data changed without the `for:david` label.
- Hosting or infrastructure details added to this public repo.

Everything else is a suggestion. The `for:david` label is read live, so after adding it, use "Re-run jobs" on the check. Claude only has read-only tools, `Write` (for the verdict and comment files), and `gh pr comment`.

### @claude and up-next

`.github/workflows/claude.yml` runs only for the repo's OWNER, MEMBER, and COLLABORATOR users.

- **Mention `@claude`** in an issue, PR comment, or review comment to ask for something.
- **Label an issue `up-next`** and Claude claims it (`in-progress`), builds it on a `claude/issue-<n>-*` branch, runs `nx affected -t lint test build`, opens a PR, and fixes Claude review blockers. It **never merges**: merging to `main` deploys, so every PR waits for David. If a change needs a sensitive area or it disagrees with a blocker, it labels the PR `for:david` and stops.

Hard limits (in the prompts and, where possible, as `--disallowedTools`): no deploys, no secrets, no contacting people, no merging or pushing to `main`, and no changes to workflows, Firestore/Storage rules, payments, or pricing.

## Nx Commands

### Dependency Graph

Visualize project dependencies:

```bash
# Open interactive graph
nx graph

# Generate static graph
nx graph --file=graph.html
```

### Affected Projects

See what's affected by changes:

```bash
# Show affected projects
nx affected:apps
nx affected:libs

# Show dependency graph of affected projects
nx affected:graph
```

### Cache Management

```bash
# Clear Nx cache
nx reset

# Run with cache disabled
nx build enrollment-portal --skip-nx-cache
```

## Troubleshooting

### Build Errors

**Issue**: TypeScript compilation errors

```bash
# Clear cache and rebuild
nx reset
rm -rf node_modules
npm install
nx build
```

**Issue**: Path mapping not found

Check `tsconfig.base.json` has correct path mapping:

```json
{
  "compilerOptions": {
    "paths": {
      "@sol/new-library": ["libs/path/to/new-library/src/index.ts"]
    }
  }
}
```

### Emulator Issues

**Issue**: Emulators won't start

```bash
# Kill processes on emulator ports
lsof -ti:5001 | xargs kill
lsof -ti:8080 | xargs kill
lsof -ti:4000 | xargs kill

# Restart emulators
firebase emulators:start
```

**Issue**: Functions not updating in emulator

The emulator doesn't always hot-reload functions. Restart emulators after function changes.

### Angular Issues

**Issue**: Changes not reflecting in browser

```bash
# Hard refresh: Cmd+Shift+R (Mac) / Ctrl+Shift+R (Windows)

# Clear Angular cache
rm -rf .angular/cache

# Restart dev server
nx serve enrollment-portal
```

## Performance Optimization

### Build Performance

```bash
# Enable parallel builds
nx run-many --target=build --all --parallel=3

# Use computation caching
# Nx caches automatically, but you can clear with: nx reset
```

### Development Performance

- Use `--skip-nx-cache` only when debugging cache issues
- Run affected commands instead of all projects
- Use Firebase emulators instead of deploying for testing

## Environment Management

### Switching Environments

```bash
# List available environments
firebase projects:list

# Switch to development
firebase use dev

# Switch to production
firebase use prod

# Use specific project for single command
firebase deploy --only functions --project=prod
```

### Environment Variables

Functions access environment config via:

```typescript
const secrets = await getSecrets();
const strings = await getStrings();
```

These are configured per environment in Firebase.

## Debugging

### Frontend Debugging

Use Chrome DevTools:
- Set breakpoints in TypeScript (source maps enabled)
- Use Angular DevTools extension
- Check Network tab for API calls

### Function Debugging

**Local (Emulator)**:
```bash
# Start functions with inspect flag
firebase emulators:start --inspect-functions
```

Then attach Chrome DevTools to the Node process.

**Production**:
```bash
# View function logs
firebase functions:log

# Tail logs in real-time
firebase functions:log --only donate

# View in Firebase Console
# https://console.firebase.google.com → Functions → Logs
```

### Firestore Debugging

Use Firestore emulator UI:
- View collections and documents
- Manually add/edit/delete data
- Test security rules

## Code Review Checklist

Before submitting code for review:

- [ ] All tests pass (`nx test`)
- [ ] No linting errors (`nx lint`)
- [ ] Code is formatted (`npm run format`)
- [ ] No console.log statements (except intentional logging)
- [ ] TypeScript strict mode passes
- [ ] Follows existing patterns in codebase
- [ ] No unused imports or variables
- [ ] Error handling in place
- [ ] Documentation updated if needed

## Useful Commands Reference

```bash
# Development
npx nx run enrollment-portal:serve:development  # Serve Angular app → localhost:4200
npx nx run student-portal:serve:development     # Serve Next.js app → localhost:4201
npx nx run functions:serve:development          # Serve Firebase functions
firebase emulators:start                        # Start Firebase emulators

# Testing
npx nx test                                     # Run all tests
npx nx affected:test                            # Test affected projects

# Building
npx nx build enrollment-portal                  # Build frontend
npx nx affected:build                           # Build affected projects

# Linting & Formatting
npx nx lint                                     # Lint all
npx nx lint --fix                               # Auto-fix lint issues
npm run format                                  # Format all files

# Deployment (automated via GitHub Actions)
# Push to main branch triggers deployment
git push origin main

# Nx Utilities
npx nx graph                                    # View dependency graph
npx nx affected:apps                            # Show affected apps
npx nx reset                                    # Clear Nx cache

# Firebase Utilities
firebase functions:log                          # View function logs
firebase projects:list                          # List Firebase projects
firebase use <project>                          # Switch project
```
