# module-viewer

A local dev tool that shows what a TypeScript codebase is made of. It analyses a project, stores the results as JSON, and shows them in an `effect/ui` web app. Read [VISION.md](VISION.md) for what it is for and [ARCHITECTURE.md](ARCHITECTURE.md) for a map of its parts and how they meet.

This is personal software with a fast feedback loop - no PRs, no remote/public deployment, the only user is the developer, and data can be regenerated easily. Most changes, including adding/modifying analyses, can be committed when ready with the main instance updated.

## Reference

- **Effect:** `node_modules/.bun/node_modules/effect/AGENTS.md` guide and examples. Its standard library covers much more than effects: collections, predicates, matching, durations, parsing, HTTP, CLI, see `docs/effect-common.md` for an overview. "Unstable" modules should be used - only their API may change.
- **Effect UI:** `node_modules/.bun/node_modules/effect/ai-docs/src/90_ui/` has a guide per topic (`<topic>/LLMS.md`) with examples. Read `01_basics/LLMS.md` first.
- **Bun:** `docs/bun.md` lists Bun's runtime APIs by kind of work, with Effect equivalents noted. Bun's own docs are in `node_modules/.bun/node_modules/bun-types/docs/`.

## Modules

- **A module is a file, or a directory when it is more than one.** A module is about one noun: `Order.ts`, or `Order/Order.ts` with its internals and a `README.md` beside it. Every other file in `Order/` is private to it, imported only from inside the directory. The pattern can be applied recursively. Tests alone do not make a module a directory.
- **A package's `exports` is its public interface.** The modules at the top of a package's `src/` are its own, and import each other freely. A library package's `exports` lists the ones other packages may use.
- **Shared internals:** a part two modules need is often a concept worth its own module. Where it isn't, it can live in a private directory both import from, such as `internal/`.
- **Case:** a noun module is PascalCase, at any level; other files are kebab-case.
- **Names:** two words where one would be an overloaded term (`DataStore`, not `Data` or `Store`).
- **Use:** a noun module is imported as a namespace, as Effect's are (`import * as Order from "./Order.ts"`). Names inside are short and read with the noun at the call site (`Order.total`), and the main shape shares the module's name (`Order.Order`).
- **Schemas:** where a shape has a Schema, a module exports the Schema and not a type beside it. A use site writes `typeof Order.Order.Type`.
- **Boundaries:** input is decoded once, where it arrives, and trusted after that. Entry points (`main.ts`, routes, handlers) wire: decode, call modules, map the result.
- **Tests** sit beside the module they test (`Order.test.ts`, or `Order/Order.test.ts`), and go through the same public interface that its callers rely on.
- **Docs:** the code is the documentation. Write only what the code itself cannot explain: beside the code it is about, or in a module's `README.md` when it is about the whole module. Read a module's `README.md` before changing it.
- **Logging:** an action a module takes is one `Effect.logInfo` line, annotated with `module` and what it acted on (`project`, `revision`, `kind`). A module's functions are `Effect.fn("Module.function")` spans.

## Packages

- Which package may import which is set by each package.json's `dependencies`, which Bun's isolated install enforces.
- `results` is Schemas and nothing else.

## Analyses and views

- A computation that needs the checkout is an analysis. One that is too slow to redo for each page, or that several views want, is a stored result, which an analysis can compute from other results. Anything else belongs to the view.
- A change to what an analysis produces takes a new version of its result kind, or old results are read as new ones.
- An analysis is a module of `packages/analysis-pipeline/src` with a pure `run`, named in `AnalysisPipeline.ts`. Its tests build a snapshot as a literal.
- A view is a module in `apps/web/src/views`, with its pure `derive` among its internals, listed in `Views.ts` by its kind and its page.

## Checks

| Command | Does |
| --- | --- |
| `bun run check` | Format check, lint and type check of the whole repo, in a few seconds |
| `bun run fix` | Format and lint autofix |
| `bun run knip` | Unused files, exports and dependencies |
| `bun --bun vitest run [path]` | Tests, all or one file; `bun run test` inside a package runs that package's |
| `bun --bun vitest related <files> --run` | Tests that import the given files |

- Type checking is part of `check`: oxlint runs TypeScript (`typeCheck`) with the Effect diagnostics. There is no separate `typecheck` script.
- Do not use `bun test` which is Bun's own runner, not Vitest config.
- Commits run `fix` on staged files; pushes run `check`, `knip` and the tests.
- `unicorn/no-array-sort` and `unicorn/no-array-reduce` fire on Effect's `Array.sort` and `Array.reduce` inside `pipe`. Call them data-first.

## The running service

The service runs in the background as an instance, and agents and people share the same ones. `scripts/instances.ts` lists them, and [ARCHITECTURE.md](ARCHITECTURE.md) says how they work.

| Command | Does |
| --- | --- |
| `bun run status` | What each instance is doing, and which build it runs |
| `bun run dev` | Starts or restarts `dev` (port 4401) from the source as it is |
| `bun run deploy` | Checks, builds, runs the build once on its own, installs it and restarts `main` (port 4400) |
| `bun run start`, `stop`, `restart` `[instance]` | `dev` when none is named. Stopping waits for running tasks unless `--now` |
| `bun run logs [instance] [-n 40] [-f]` | The instance's log. The files are in `var/<instance>/logs` |
| `bun run copy-data` | Replaces `dev`'s data with a copy of `main`'s |

- Try a change on `dev`. `main` is the one in use, and changes only by a deploy.
- No default is `main`'s. The scripts are about `dev` when no instance is named, and the command line (`bun run analyze`, `bun run project`) asks `dev` unless `--service http://localhost:4400` says otherwise. Keep it so for anything new that is run from the source.
- A service keeps the code it started with, so restart `dev` after a change. An open page loads again by itself once the service that answers it is another build.
- A service that fails to start says why in `var/<instance>/logs/output.log`.
- Never start the server entry by hand on an instance's port or home.
