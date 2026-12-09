# Architecture

> **Draft.** These are the concepts so far and the ideas behind each. A proof of concept is being built to settle them, and much of this will change. [VISION.md](VISION.md) says what the project is for.

## Modules

The system is a set of modules, following the Modules rules in AGENTS.md. A module is its interface: what it offers, in its own words. How it does it is private, and so are the open questions about how. The more of the design that sits behind an interface, the less any decision costs to change.

A module is one file in a package. Packages exist where a boundary needs one: `domain` and the browser half of `web` must stay free of server code, because they are bundled for the browser.

Module names are two words where one would be an overloaded term (`DataStore`, not `Data` or `Store`).

```
 module-viewer.jsonc ──► ProjectConfig   (read by any module)

 checkout ──► ProjectSource ──► AnalysisPipeline ◄──► DataStore ◄── agents read its files
                                                          │
                                           views  (derive, when read)
                                                          │
                                                      ViewerApi  (RPC)
                                                          │
                                                        WebApp
```

`analyze` runs the left half and stops. `serve` runs the right half over whatever is stored. Neither needs the other to be running.

## Packages

| Package | Runs in | Holds |
| --- | --- | --- |
| `domain` | Bun and the browser | The shapes that cross a boundary and the pure functions over them: `ResultKind`, `ResultEntry`, `ViewKind`, the result of each analysis (`PackageInventory`, `ImportGraph`), each view (`LineCounts`, `ModuleDependencies`) and `ViewerApi`. It depends on `effect` alone. |
| `analysis` | Bun | Turning a project into stored results: `ProjectConfig`, `ProjectSource`, `SourceSnapshot`, `DataStore`, the analyses and `AnalysisPipeline`. |
| `web` | Browser, and Bun to serve it | The `effect/ui` app and `ThemeTokens`. `WebAssets` bundles the app and serves it. |
| `cli` | Bun | The process: the `analyze` and `serve` commands, the `ViewerApi` handlers, and `ActionLog`. |

`domain` imports no other package. `analysis` and `web` import `domain`. `cli` imports all three, and nothing imports `cli`.

## Concepts

- **Project:** a repository to be analysed, such as `iirc-network`.
- **Revision:** what identifies the content of a project that was analysed. A name such as a branch resolves to a commit, and a commit never changes. A checkout with uncommitted changes is its commit and a hash of what was read (`Revision` in `domain` holds how one is written).
- **Subject:** the thing a view is about: a project, package, module or symbol. Every subject has an address, so a view can link to any subject it shows.
- **Analysis:** a pure function from source, or from other analyses' results, to a result with a Schema.
- **Result kind:** the identity of what one analysis produces: an id, a version and the Schema of its results. A changed analysis takes a new version.
- **Result:** what an analysis produced from one revision of a project. It is a cache entry, and can always be recomputed.
- **View:** a question answered about a subject: the results it reads, a pure derivation of its data from them, and how that data is drawn.
- **View kind:** the identity of a view: an id, a title, what it shows, and the result kinds it reads.

## Proof of concept

The first version does one thing end to end: compute some data from a checkout, store it, and show it in the web app.

- Two analyses: `PackageInventory` and `ImportGraph`.
- Two views, both about a whole project: `LineCounts` and `ModuleDependencies`.
- The web app never asks for an analysis. It shows what is stored, and says so when nothing is.
- A project is a checkout on disk. `iirc-network` is read from a clone kept for this purpose, `../iirc-network-analysis`, so work in the main checkout cannot disturb an analysis.

Left for later, each behind an interface that already exists:

- Reading a revision from git objects instead of the working tree (`ProjectSource`).
- Analysis on demand, progress streams and the receipts RPC (`ViewerApi`).
- Per-file results keyed by blob id (`AnalysisPipeline`, `DataStore`).
- Subjects smaller than a project.

## ProjectConfig

Gives any module the details it needs about projects: where a repository is and, later, its package layout, conventions and settings. It also says where the data directory is.

This is the most flexible part of the system. It can read a config file, CLI flags or the environment, and it can stand in for things that are not built yet. A detail can live here while its proper owner is still being worked out, and move there later.

- **Now:** it reads `module-viewer.jsonc`, decoded once through a Schema. Paths in the file are relative to the file. The file is parsed as JSON5, because the formatter writes trailing commas that strict JSONC does not allow.
- The data directory is here only until it has a better owner.

## ProjectSource

Provides the input data of a project at a revision as a `SourceSnapshot`: the revision and the project's text files with their contents. A caller does not know whether that was read from git objects, an archive or a checkout.

- **Now:** it reads the working tree of the checkout: the files git tracks, and new files it does not ignore. The revision of a clean tree is its `HEAD` commit. A tree with uncommitted changes gets a revision made from that commit and a hash of its content, so a revision always identifies what was read.
- **Next:** git objects suit most analyses. `git ls-tree` gives the tree, `git cat-file --batch` the contents, and `git log` the history, all without touching the working tree.
- Each file's git blob id is a content hash, which caching can use for free (see [AnalysisPipeline](#analysispipeline)).
- Some analyses need a real checkout. The `effect-tsgo` language service, for example, needs installed dependencies. For those, ProjectSource could provide a worktree.
- Uncommitted changes could be a revision of their own. `git hash-object` gives working-tree files the same kind of id, so their per-file results still cache.
- A snapshot holds every file's content in memory. That is fine for the projects in view, and a large one would need contents read on demand.

## DataStore

Stores and retrieves results. A result is addressed by its kind, the project and the revision it was computed from, and is encoded and decoded through the kind's Schema. Nothing outside it knows where or how results are kept.

- It offers `get` and `put` at an address, and `entries` for everything stored about a project. Which revision to read is not its decision: a caller picks one from the entries.
- **Now:** JSON files in the data directory, which agents can read with `jq`. An in-memory layer serves tests.
- Layout, naming and clean-up of old entries are internal.
- Alternatives such as SQLite can be added behind the same interface.
- A result that no longer decodes, for example after its Schema changed, is a miss, not an error.

## AnalysisPipeline

Brings a project's results up to date for its current revision: it takes a snapshot from ProjectSource, returns what DataStore already has, computes the rest, and reports which was which.

- An analysis is a module with a pure `run` function from a snapshot, and from the results of the analyses it reads, to its result. The result's kind and Schema are in `domain`, where views and the browser can read them.
- **Now:** the pipeline names its analyses and passes each the results it reads. There are two, so there is no dependency graph yet.
- **Next:** an analysis declares its inputs, and the pipeline works out the order. It answers "the result of analysis A on project P at revision R" on demand.
- Per-file analyses can be keyed by blob id instead of commit. Walking through history then recomputes only the files that changed, and a new analysis applies to old commits at the same cost.
- History is the exception, because its input is the commit graph up to R, not the tree.
- Analyses:
  - **PackageInventory** (now): packages and their `exports`, source files and line counts.
  - **ImportGraph** (now): import and re-export statements with their resolved targets, imported names and whether they are type-only, using oxc's parser. Relative specifiers and the project's own packages are resolved here; `oxc-resolver` can take over when a project needs more.
  - **Symbols:** each module's declarations, exports and re-exports.
  - **History:** per-file changes following renames, and which files change together.
- **Lenses** are analyses about one project's conventions. The first is this template's module rules: a module and its private directory, imports that reach into another module's private directory, and `exports` against top-level modules.
- **Later:** an Effect lens covering services, layers, schemas, errors and HttpApi endpoints, read through the `effect-tsgo` language service.

## Views

A view is a module in `domain` with a `kind` (a `ViewKind`), the Schema of its data, and a pure `derive` from the results it reads to that data. How it is drawn is a page in `web`.

- **Now:** `LineCounts` (from PackageInventory) and `ModuleDependencies` (from PackageInventory and ImportGraph).
- `ViewerApi.views` is the one list of the views there are. The web app reads it for the addresses a view can have and for a project's list of views, and it does not compile until a page draws each kind in the list.
- Adding a view is a module in `domain`, an entry in that list with its request, a handler of a few lines, and a page with its query.
- A view is derived from results of one revision. `ViewKind.available` is the one rule for whether a view can be shown and at which revision: the newest that has every kind the view reads, at the kind's current version. The server and the web app both use it, so a link to a view is never offered for something the server will not serve.
- What a view reads is still written twice: in its kind, and as the reads its handler passes to `derive`. A read of a kind that is not in the list fails when it is asked for, not when it compiles.
- **Next:** a view that carries its `derive` with its kind, so its handler is generic and the reads are written once.
- Pairing one derivation with one view is simplest to reason about, but risks duplication. Derivations shared by several views may become a concept of their own.
- Because the derivation is pure, it can run on the server or in the browser. It runs on the server for now, in the ViewerApi handlers.
- **Pure** does not mean slow to compute. Derived numbers such as fan-in, depth and cycles are computed when read and never stored, so they cannot fall out of step with their source. Effect's `Graph` module does the graph work.

## ViewerApi

An Effect RPC group between the server and its clients. Its handlers wire: every view goes through one `show`, which checks the project, takes the revision from `ViewKind.available`, reads the results at it from DataStore, derives, and returns the data with the revision it came from.

- **Now:** `ListProjects`, with what is stored for each, and one request per view. A view that no revision can show fails with `ViewUnavailable`, which names the kinds that are missing, and a project that is not configured with `ProjectUnknown`. The client writes the sentence.
- The contract carries its own mount point: the path, HTTP as the protocol, and the serialization, so the server and every client agree.
- **Next:** view data by project, revision, view and subject, progress streamed while the AnalysisPipeline works, and receipts.
- The CLI and, later, an MCP server (`effect/ai`'s `McpServer`) can use the same contract.

## WebApp

An `effect/ui` app using the kit's unstyled, accessible components, served by an Effect HTTP server. In `effect/ui`, components are Schemas with pure `init`, `update` and `view`. It reads ViewerApi through `effect/ui` queries.

- **Now:** three kinds of page, one for each thing there can be none or many of, with the address saying which:
  - `/` lists the projects.
  - `/projects/:project` lists a project's views and its stored data.
  - `/projects/:project/views/:view` is one view of a project.
- Every page draws itself in a `PageFrame`: a bar with a breadcrumb `Trail` from the projects down to the page, and below it the only part that scrolls. Each crumb above the page is a link, and the page itself is the heading. A view's page (`ViewFrame`) adds the revision and a summary to the bar.
- Every list is a `Listing` and says so with a `Notice` when it is empty, so the three read alike.
- Both views are drawn as our own HTML and SVG, styled by tokens.
- **Next:** switching between the siblings of a crumb (another project, view or revision) without going up a level, and a page for one stored result.
- `WebAssets` bundles the browser entry with Bun's bundler when the server starts, and serves it. There is no Vite and no server rendering yet. `effect/ui` also has a Vite plugin (`HtmlServerVite`) for server rendering and hot reloading, if that is wanted later.
- **Next:** the shell: a tree of packages, modules and symbols, a command palette, resizable panes.
- Third-party widgets attach through `Mount` or as custom elements, so a visualization library needs a core that works without a framework, not a React wrapper. Candidates, chosen per view:
  - **Graphs:** our own SVG over a layout from Effect's `Graph` or ELK, Cytoscape.js, or sigma.js for very large graphs.
  - **Charts:** ECharts, Observable Plot (plain SVG, styled by CSS), or TanStack Charts if it has a framework-free core.
  - **Hierarchies:** `d3-hierarchy` layouts drawn as our own SVG.
  - **Source:** Shiki, or CodeMirror through a `Mount`.
  - **Tables:** the kit's `VirtualGrid` and `VirtualList`.

## ThemeTokens

A small, fixed set of tokens, as CSS custom properties, which every style uses. It is inspired by shadcn's semantic tokens.

- **Colour** is semantic, never literal: background, foreground, muted, surface, border, accent, and status colours. Charts have categorical and sequential ramps. There are light and dark sets.
- **Spacing, type, radius and density** each have a scale. Nothing is sized ad hoc.
- Each component has its own CSS, written only in tokens. That CSS adapts a visualization library to the tokens, not the reverse.
- Libraries that draw to canvas or WebGL cannot read CSS variables. A bridge reads the computed tokens into each library's theme object.

## Command line

An Effect CLI with the same reach as the web app.

- **Now:** `analyze <project>` runs the AnalysisPipeline and prints its report, and `serve` serves ViewerApi and the web app.
- **Next:** `show` a subject as Markdown for agents.

## ActionLog

Every module logs the actions it takes, with what they acted on: what ProjectSource read, what the AnalysisPipeline computed or found in DataStore, and what failed and why. This is the receipt trail.

- An action is one `Effect.logInfo` line, annotated with `module` and with what it acted on, such as `project`, `revision` and `kind`. A module's functions are `Effect.fn("Module.function")` spans.
- **Now:** ActionLog is a logger that appends every line as JSON to `actions.jsonl` in the data directory, beside the console output. It lasts beyond the process and agents can read it.
- **Next:** reading it in the web app and through the CLI.
- Open: whether the trail is kept by DataStore or stays a log of its own.
- AnalysisPipeline and DataStore each log the same step from their own side (`result computed` and `result stored`). That is two lines per result, and it may be worth giving one of them the say.

## Prior art

`../codebase-map` was an earlier one-shot tool. These parts are worth salvaging as ideas, not as structure:

- reading git churn;
- matching each test to its module;
- the `effect-tsgo` language-service client that reads service and layer types by hover.

Its view code is tightly coupled to its analysis, which is the opposite of this design.

## Open questions

- How ProjectSource reads a revision: git objects, archives or worktrees, and when each one.
- How analyses that need installed dependencies get a checkout.
- How an analysis declares its inputs, and whether `ResultKind` and the analysis stay split across `domain` and `analysis`.
- DataStore's address design beyond one revision per result, how it clears old entries, and whether `entries` needs an index once reading every stored file is too slow.
- Where a view's derivation runs, and whether a view's request, handler and query can be derived from its kind instead of written per view.
- ProjectConfig's input format, and where the data directory belongs.
- Where the action log is kept.
- The dev setup: Bun's bundler as now, or Vite for hot reloading and server rendering.
