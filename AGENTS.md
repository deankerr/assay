# module-viewer

A local dev tool that shows what a TypeScript codebase is made of. It analyses a project, stores the results as JSON, and shows them in an `effect/ui` web app. Read [VISION.md](VISION.md) for what it is for and [ARCHITECTURE.md](ARCHITECTURE.md) for its modules and where each kind of module lives.

Bun monorepo: entry points in `apps/*`, everything they compose in `packages/*`, Effect 4, Vitest, oxlint and oxfmt through Ultracite, knip.

## Reference

- **Effect:** `node_modules/.bun/node_modules/effect/AGENTS.md` guide and examples. Its standard library covers much more than effects: collections, predicates, matching, durations, parsing, HTTP, CLI, see `docs/effect-common.md` for an overview. "Unstable" modules should be used - only their API may change.
- **Effect UI:** `node_modules/.bun/node_modules/effect/ai-docs/src/90_ui/` has a guide per topic (`<topic>/LLMS.md`) with examples. Read `01_basics/LLMS.md` first.
- **Bun:** `docs/bun.md` lists Bun's runtime APIs by kind of work, with Effect equivalents noted. Bun's own docs are in `node_modules/.bun/node_modules/bun-types/docs/`.

## Modules

- **A file is public, its directory is private.** A module is one file about one noun (`Order.ts`). A directory beside it with the same name (`Order/`) holds that module's internals, imported only by the module and the files inside the directory. The pattern can be applied recursively. Library package `exports` lists the top-level modules.
- **Shared internals:** a part two modules need is often a concept worth its own module. Where it isn't, it can live in a private directory both import from, such as `internal/`.
- **Case:** a noun module is PascalCase, at any level; other files are kebab-case.
- **Use:** a noun module is imported as a namespace, as Effect's are (`import * as Order from "./Order.ts"`). Names inside are short and read with the noun at the call site (`Order.total`), and the main shape shares the module's name (`Order.Order`).
- **Schemas:** a module exports the schema, not a type beside it. A use site writes `typeof Order.Order.Type`.
- **Boundaries:** input is decoded once, where it arrives, and trusted after that. Entry points (`main.ts`, routes, handlers) wire: decode, call modules, map the result.
- **Tests** sit beside the module they test (`Order.test.ts`), and go through the same public interface that its callers rely on.
- **Docs:** the code is the documentation. Write only what the code itself cannot explain.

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
- A `describe` title that equals an imported namespace's name is rewritten by `fix` to pass the namespace itself, which Vitest rejects. Title it by what is tested, such as `"InventoryAnalysis.run"`.
- `unicorn/no-array-sort` and `unicorn/no-array-reduce` fire on Effect's `Array.sort` and `Array.reduce` inside `pipe`. Call them data-first.
