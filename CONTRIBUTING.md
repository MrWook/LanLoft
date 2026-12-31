# Contributing to LanLoft

Thanks for helping. This guide covers how to set up the code, how the repository is laid out and what a change needs
before it can be merged. To run a LAN party with LanLoft instead, see the
[documentation for organizers](https://mrwook.github.io/LanLoft/guide/getting-started).

## Report a bug or suggest a feature

Open an issue on GitHub. For a bug, say what you did, what you expected and what happened instead, with the version
of LanLoft and, if it's about a page, the browser. Report a security problem privately, as `SECURITY.md` describes,
never in a public issue.

For a bigger change, open an issue first, so we can agree on the approach before you put work into it.

## Set up

You need Node 24 (see `.nvmrc`), [Bun](https://bun.sh/) and Docker. Copy `apps/backend/.env.example` to
`apps/backend/.env` and set `APP_MYSQL_PASSWORD` and `APP_JWT_SECRET`, then:

```sh
bun install                                           # also installs the git hooks
cd apps/backend && docker compose up -d && cd ../..   # MariaDB
bun run dev                                           # backend on :6101, frontend on :6100
```

On its first start the backend sets up the database and logs the password of the `admin` once. Swagger UI is at
http://localhost:6101/documentation/.

## Repository layout

LanLoft is a Turborepo monorepo with Bun workspaces. Run the scripts from the root; they fan out to the workspaces.

| Path                                                   | What it holds                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------- |
| `apps/backend`                                         | Fastify API, Drizzle ORM over MariaDB                          |
| `apps/frontend`                                        | Nuxt app, Vue 3 and Vuetify                                    |
| `apps/docs`                                            | the documentation for organizers, a VitePress site             |
| `apps/e2e`                                             | Playwright end-to-end and visual tests                         |
| `apps/poll-agent`                                      | the agent that polls the game servers of the LAN               |
| `apps/lan-server`                                      | the image of the ETI lan-server, built by hand                 |
| `packages/shared`                                      | the TypeBox schemas of the API, shared by backend and frontend |
| `packages/eslint-config`, `packages/typescript-config` | the shared lint and TypeScript presets                         |

Each area has a guide in `.claude/rules/` (backend, frontend, the API contracts, live updates and every domain). They
are written for coding agents but are the best description of how an area works, so read the one of the area you
change. `CONTEXT.md` defines the domain terms and the words to avoid for them; use them in code, UI texts and docs, and
add a term there when your change brings a new one.

## Make a change

1. Fork the repository and create a branch from `main`.
2. Make the change, with tests for the behavior it adds or fixes.
3. Run the checks below.
4. Open a pull request against `main` that says what changed and why. Link the issue it closes.

Keep a pull request to one concern; a refactoring the change needs goes into a commit of its own.

### Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`,
`test:`, `build:`, `ci:`, `chore:`, …), written as a sentence in the imperative that says what the commit does, e.g.
`fix: name the organizers instead of MrWook in the seeded welcome text`. The `commit-msg` hook checks the format, the
`pre-commit` hook runs `eslint --fix` on the staged files.

### Code style

ESLint enforces the style and runs Prettier, so `bun run lint` formats every file it checks. Beyond what it catches:

- TypeScript without `any`, without `as` casts and without non-null assertions (`foo!.bar`) in the source; narrow
  with a check instead.
- Comments are `//` lines in full sentences that say why the code does something, not what it does. No JSDoc.
- The UI has German and English texts (`de.json`, `en.json` in the frontend); a new text goes into both.

### Checks

| Command               | What it does                                                    |
| --------------------- | --------------------------------------------------------------- |
| `bun run lint:check`  | ESLint without `--fix`, as the CI runs it                       |
| `bun run typecheck`   | TypeScript                                                      |
| `bun run test`        | unit tests, one workspace after another (backend's need Docker) |
| `bun run test:e2e`    | Playwright against a running setup                              |
| `bun run test:visual` | screenshot comparison, macOS only                               |
| `bun run build`       | production build                                                |

The CI runs lint, typecheck and the unit tests on every push. The e2e and visual tests run only locally: run them when
you change the UI, one kind of test after the other, never at the same time. To run one workspace only, use Turbo's
filter, e.g. `bun run test --filter=@lan-loft/backend`.

A UI change that changes how a page looks needs new screenshots: run `bun run test:visual --update-snapshots` in
`apps/e2e`, check the new images and commit them with the change. A new page or dialog gets a screenshot of its own.

### Dependencies

Versions are pinned exactly. Add a dependency only when the change needs it, to the workspace that uses it.

### Documentation

A change that organizers notice (a new feature, a setting, a step of the setup) goes into the docs in `apps/docs`
(`bun run dev` there), in the same pull request.

## License

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE) of the project.
