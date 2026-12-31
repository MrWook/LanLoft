# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

LanLoft is a companion web app for running LAN parties: game/timetable info, a livestream page, file downloads, an ETI-based "who is playing what" tracker, game server status, tournaments, and an admin area for managing all of it. It is a Turborepo monorepo using Bun workspaces (`packageManager` in `package.json`, `bun.lock`, the hoisted layout of `bunfig.toml`); Bun only installs and runs the scripts, the apps run on Node 24 (see `.nvmrc`).

## Repository layout

- `apps/backend` — Fastify 5 API, TypeScript, Drizzle ORM over MySQL/MariaDB (`@lan-loft/backend`)
- `apps/frontend` — Nuxt 4 app, Vue 3 + Vuetify (`@lan-loft/frontend`)
- `apps/docs` — the documentation for the organizers of a party, a VitePress site that `.github/workflows/docs.yml` deploys to GitHub Pages (https://mrwook.github.io/LanLoft/) on every push to main that changes it; the README keeps the quick start and the development part (`@lan-loft/docs`)
- `apps/e2e` — Playwright end-to-end tests that run against an already running environment (`@lan-loft/e2e`)
- `apps/poll-agent` — standalone Node agent that queries the game servers of the LAN with GameDig and reports them to an online LanLoft, bundled by esbuild into one `.mjs` that the release attaches (`@lan-loft/poll-agent`)
- `apps/lan-server` — no workspace: the Dockerfile and `build.sh` of the ETI lan-server image, built and pushed by hand from the release zips of eti-lan.xyz unpacked into the ignored `vendor/` (its `README.md`, and `.claude/rules/deployment.md`)
- `packages/shared` — TypeBox request/response schemas and shared types, imported by both apps as `@repo/shared` (import paths look like `@repo/shared/src/api/...`)
- `packages/eslint-config`, `packages/typescript-config` — shared lint/tsconfig presets consumed via `@repo/eslint-config` / `@repo/typescript-config`

## Commands

All root scripts fan out to workspaces via Turborepo; run them from the repo root.

```
bun install
bun run dev          # turbo run dev — backend on :6101, frontend on :6100
bun run build        # turbo run build
bun run lint         # turbo run lint --continue — eslint --fix in every workspace
bun run lint:check   # turbo run lint:check --continue — eslint without --fix, as the CI runs it
bun run typecheck    # turbo run typecheck --continue
bun run test         # turbo run test --concurrency=1 — one workspace after another, each Vitest on half the cores
bun run test:e2e     # turbo run test:e2e — Playwright, needs a running environment (see `.claude/rules/e2e.md`)
bun run test:visual  # turbo run test:visual — screenshot comparison, starts its own app (see `.claude/rules/visual.md`)
bun run format       # prettier --write on **/*.{ts,tsx,md}
```

To scope a command to one workspace, either `cd` into it or use Turbo's filter, e.g. `turbo run test --filter=@lan-loft/backend`. `test`, `typecheck`, `lint` and `lint:check` depend on the script-less `transit` task (`"dependsOn": ["^transit"]`), which puts the hashes of the workspaces a workspace depends on into its own, so a change in `packages/shared` is no cache hit for the apps.

Never run the kinds of tests at the same time: run `bun run test`, `bun run test:e2e` and `bun run test:visual` one after another, each only once the previous one has finished.

`bun install` installs the git hooks (husky, `prepare`): `commit-msg` runs commitlint (Conventional Commits, `commitlint.config.cjs`), `pre-commit` runs lint-staged, i.e. `eslint --fix` on the staged files of `apps/*` and `packages/shared`, each with the config of its workspace. The CI (`.github/workflows/ci.yml`) runs `bun run lint:check`, `bun run typecheck`, the tests of the backend, the poll agent and the shared package, and the frontend's tests in four shards (`--shard`) as parallel jobs on every push, since a single runner's four cores made them take 19 minutes; `.github/actions/setup` restores `node_modules` (keyed by the lockfile and the manifests) and each job's `.turbo/cache`, so a task whose inputs didn't change replays. It fails on a critical advisory of a production dependency (`bun audit --prod --audit-level=critical`); the release skips the audit, so a tag deploys whatever the advisories say. A fixed version that a dependency pins below goes into the root's `overrides` (`fast-xml-parser` for `gamedig`). E2E and visual tests run locally only. Files that belong to this machine only (notes, dumps, the files of a party) go into the ignored `.local/`.

In an agent session (std-env's `isAgent`, e.g. Claude Code) the tests print little: Vitest reports with `minimal` (the failed tests with their console output, then the totals) and coverage as `text-summary`, Playwright with `dot`, and the backend's full-server specs log nothing (`APP_LOG_LEVEL=silent`, set in `tests/setup/setupVitest.ts`). Turbo's strict env mode would hide the agent from the tasks, so `turbo.json` passes the agents' variables through (`globalPassThroughEnv`) and hashes them into `test`, so a cache hit never replays a person's full log to an agent. A new variable std-env detects goes into both lists. For the full output, add `--reporter=default` (Vitest) or `--reporter=list` (Playwright), or set `APP_LOG_LEVEL=info`.

### Dependency updates

The versions are pinned exactly. An update leaves out these, whatever `bun outdated` says:

- `@nuxt/devtools` (stays on 3), `typescript` (stays on 6, not 7) and `@types/node` (stays on 24, the Node of `.nvmrc`): not to be updated.
- `@vite-pwa/nuxt` (stays on 1): 2 renames the `workbox` option to `generateSW`, which has no `importScripts` any more, so `importScripts: ['/push-sw.js']` in `nuxt.config.ts` fails the build and the push handler would need a service worker of our own (`injectManifest`/`buildSW`). That is a migration of its own.

The `overrides` of the root `package.json` force fixed versions of audit findings, each for every package that depends on it: Bun takes no parent in the path, so a fix that needs a major its parent does not allow (`tar` of `@mapbox/node-pre-gyp`, `glob` of `workbox-build`, `minimatch` of `readdir-glob`) stays open until the parent depends on a fixed version itself. An update checks each override and drops it once every dependent does.

Bun runs the install scripts of a dependency only when it is in `trustedDependencies` of the root `package.json` (or on Bun's own list, e.g. `esbuild`); `bun pm untrusted` lists the blocked ones. None is needed yet: `@swc/core`, `@parcel/watcher` and `protobufjs` stay blocked.

### Code style

Prettier runs inside ESLint (`prettier/prettier` in `packages/eslint-config`), so `bun run lint` formats every file it lints, `.vue` included, while `bun run format` covers only `ts`, `tsx` and `md`. That config enforces `no-explicit-any` and the `no-unsafe-*` rules: a spec casts an asymmetric matcher (`expect.any(Number) as number`, `expect.objectContaining(...) as unknown`), reads `response.json<T>()` and types `JSON.parse` and its spies (`MockInstance<Repository['method']>`). `no-non-null-assertion` is on for the source and off for the specs (`**/*.spec.ts`, `**/tests/**`), which know their lookups succeed; `no-unnecessary-condition` is on everywhere. The DOM types and an index without `noUncheckedIndexedAccess` claim more than the runtime keeps, so a first row or a lookup that may miss is read with `.at(0)` or typed `| undefined` (`Partial<Record<…>>`, `(): Clipboard | undefined => navigator.clipboard`), a flag a callback sets sits in an object (`const refusal = { isChanged: false }`), and a value another path changes across an await carries a commented disable. Comments are `//` lines in full sentences that say why (see `services/orders/orderLines.ts`); the code uses no JSDoc. An `if` condition never holds an `await`: the awaited value goes into a named const first and the `if` tests that (`const isRemoved = await repository.remove(id)`, then `if (!isRemoved)`); an await that only ran behind a `&&` or `||` stays behind it, in a nested `if` or in the const's own `&&`. Neither does a value of an object literal or a branch or condition of a ternary, down to three levels below it (`(await x) ?? ''`): the awaited value goes into a named const before it, in the order the awaits ran, and a ternary whose branches each await a call becomes `await (condition ? a() : b())`, so the call of the other branch still never runs. `no-restricted-syntax` in `packages/eslint-config` enforces both.

## Area guides

The guides for each area live in `.claude/rules/` and load on their own once Claude reads or edits a file of that area (the `paths` in their frontmatter). Before planning a change in an area none of whose files are open yet, read its guide.

- `backend.md`: Fastify bootstrap, routes and permissions, data layer, backend commands and tests (`apps/backend`)
- `frontend.md`: Nuxt layout, `useApiCall`, composables, dates, frontend commands and tests (`apps/frontend`)
- `shared-api.md`: the TypeBox contracts in `packages/shared` and how AJV coerces them
- `live-updates.md`: the websocket topics, `useLiveUpdates`, pages that follow a clock
- `e2e.md`, `visual.md`: the Playwright suites
- `eti.md`, `tournaments.md`, `game-search.md`, `orders.md`, `food-runs.md`: the domains
- `game-servers.md`: the GameDig poll, outages and the poll agent (`apps/poll-agent`)
- `content.md`: markup and FAQ versions, game texts, editing downloads, handled feedback
- `parties.md`: archiving and wiping a party, backup and restore, the party simulation
- `notifications.md`: `Notifier`, notification areas, quiet hours, announcements and their scheduler
- `webhooks.md`: the webhooks of the settings, their deliveries and the sender
- `chat.md`: the chat rooms, groups and direct messages, blocks, presence, the wipe
- `duty.md`: the duty roster's shift swaps
- `deployment.md`: compose setup, images and release

The domain terms (and the words to avoid for them) are defined in `CONTEXT.md` at the root; use them in code, UI texts and docs, and add a term there when a new domain brings one.
