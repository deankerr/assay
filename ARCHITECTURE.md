# Architecture

> **Draft.** These are the concepts so far and the ideas behind each. A proof of concept is being built to settle them, and much of this will change. [VISION.md](VISION.md) says what the project is for.

## Modules

The system is a set of modules, following the Modules rules in AGENTS.md. A module is its interface: what it offers, in its own words. How it does it is private, and so are the open questions about how. The more of the design that sits behind an interface, the less any decision costs to change.

Module names are two words where one would be an overloaded term (`DataStore`, not `Data` or `Store`).

## Layout

Everything that can be done with the projects is a short list of actions: list them, add one, remove one, read a stored result, analyse one, delete what is stored for a revision. `ProjectActions` is that list, and it is the interface of the tool. One long-running process, the service, performs the actions. The web app and the command line are its clients, and neither does anything to a project except by asking it.

```
   apps/web ────┐                    ┌─► ProjectCatalog    (the projects there are)
   apps/cli ────┼─► ProjectActions ──┼─► AnalysisPipeline  (reads a checkout, writes results)
   (later: MCP)─┘   (apps/server     │          │
        │            performs them)  └─► DataStore ◄───────┘
        │                                (files)
   scripts ─────┴─► ServiceControl ────► the service itself (status, tasks, log, stop, restart)
```

```
apps/                  entry points, and nothing imports one
  server/              the service: performs the actions, and serves the web app. Two entries: from source, and as a build
  cli/                 a client on the command line: `analyze` and `project`
  web/                 the browser app, a client
    views/             none to many: one module per view

packages/
  domain/              the terms the rest is written in: Project, Revision, ResultKind, ResultEntry
  results/             what each analysis stores (PackageInventory, ImportGraph, ModuleSymbols)

  project-actions/     the actions: what a client may ask, and what the service does for each
  analysis-pipeline/   reads a checkout and writes results: the reader and every analysis are its internals
  data-store/          where results are kept
  project-catalog/     the projects there are
  service-control/     running a service: its instance, log, tasks and control actions. Knows nothing of projects

scripts/               starting, stopping, building and deploying the instances that `instances.ts` lists
var/                   one home per instance: its data, its logs, and for `main` the deployed build (not in git)
```

- **Terms** (`domain`) depend on `effect` alone.
- **`results`** is Schemas and nothing else. It is the contract between an analysis, which writes a result, and a view, which reads it. A result's kind and version are in it; how the result is computed is not.
- **The actions** are one package of two files. `ProjectActions` is what a client may ask, as an Effect RPC group, with the client that calls it. `ProjectActionsHandlers` is what the service does for each, and the one place the services are put together.
- **Services** (`DataStore`, `ProjectCatalog`, `AnalysisPipeline`) are one package each, and only the handlers use them.
- **An analysis** is internal to `AnalysisPipeline`. What it reads from a checkout is decided by what its analyses need, so reading and analysing are one package and not a seam between two. Inside it the analyses stay pure functions of what was read.
- **A view** is one module in `apps/web/src/views` that names the results it reads, derives what it shows from them and draws it. Nothing outside that module changes when a view is added, apart from the one list of views.
- **One process** holds the services, so whatever has to be coordinated between actions has one place to live. Today that is one analysis of a project at a time. A queue, a watch on a checkout, or telling the web app what another client did would go there too.
- **The browser** must not import server code. `web` reaches `domain`, `results` and the `ProjectActions` file, none of which has any. The handlers are a second file so that it never reaches them.

## Concepts

- **Project:** a repository to be analysed.
- **Revision:** what identifies the content of a project that was analysed. A name such as a branch resolves to a commit, and a commit never changes. A checkout with uncommitted changes is its commit and a hash of what was read (`Revision` in `domain` holds how one is written).
- **Subject:** the thing a view is about: a project, package, module or symbol. Every subject has an address, so a view can link to any subject it shows.
- **Analysis:** what is true of the code at one revision. It needs the checkout, it may be costly, and its result is stored. Past the reading of the checkout it is a pure function, of what was read and of other analyses' results.
- **Result kind:** the identity of what one analysis produces: an id, a version and the Schema of its results. A changed analysis takes a new version.
- **Result:** what an analysis produced from one revision of a project. It is a cache entry, and can always be recomputed.
- **View:** what one screen shows about a subject: the results it reads, a pure derivation of its data from them, and how that data is drawn. It needs only stored results, it is cheap, and nothing of it is stored.
- **View kind:** the identity of a view: an id, a title, what it shows, and the result kinds it reads.

## Proof of concept

The first version does one thing end to end: compute some data from a checkout, store it, and show it in the web app.

- Three analyses: `PackageInventory`, `ImportGraph` and `ModuleSymbols`.
- Three views, all about a whole project: `LineCounts`, `ModuleDependencies` and `ModuleInterfaces`.
- The web app shows what is stored, and says so when nothing is. A project's page can have it analysed, and can remove what is stored for a revision.
- A project is a checkout on disk.

Left for later, each behind an interface that already exists:

- Reading a revision from git objects instead of the working tree (`AnalysisPipeline`).
- Progress streamed while an analysis runs, and the receipts as an action (`ProjectActions`).
- Per-file results keyed by blob id (`AnalysisPipeline`, `DataStore`).
- Subjects smaller than a project.

## ProjectCatalog

The projects there are: for each a name and the absolute path of its git checkout. Later it can hold more of what a module needs to know about a project, such as its package layout, conventions and settings. The service is its only writer, so no file is edited by hand and nothing has to be reloaded.

- It offers `projects`, `project` by name, `add` and `remove`.
- `add` is where what is offered becomes a project or is refused: the name must be one plain word (`Project.Name`), the root an absolute path that holds a `.git`, and the name free. After that a project is trusted.
- A name is not changed and a root is not moved. That is a removal and an addition, because the name is what results are stored under.
- **Now:** one JSON file per project at `<data directory>/projects/<name>.json`, so adding and removing are one file each. A record that no longer decodes is logged and left out. An in-memory layer serves tests.

## The data directory

Everything the service keeps: the projects and their results. `MODULE_VIEWER_DATA` says where it is, read once by the service's entry point, and a relative path is from where the service is started.

- **Now:** it is `data` when the variable is not set, in the working directory, where it is easy to look at while the tool is young.
- **Later, likely:** a directory of the user's own, such as `~/.local/share/module-viewer`, so that it does not depend on where the service is started.

## DataStore

Stores and retrieves results. A result is addressed by its kind, the project and the revision it was computed from, and is encoded and decoded through the kind's Schema. Nothing outside it knows where or how results are kept.

- It offers `get` and `put` at an address, `entries` for everything stored about a project, `remove` for everything stored at one revision of it, of every kind and version, and `clear` for everything of a project. Which revision to read is not its decision: a caller picks one from the entries.
- Removing is by revision because a view needs every result it reads from one revision, so part of a revision is of no use.
- **Now:** JSON files in the data directory, which agents can read with `jq`. An in-memory layer serves tests.
- Layout, naming and clean-up of old entries are internal.
- Alternatives such as SQLite can be added behind the same interface.
- A result that no longer decodes, for example after its Schema changed, is a miss, not an error.

## AnalysisPipeline

Reads a project's git checkout and brings its results up to date for the revision the checkout is at: it returns what DataStore already has, computes the rest, and reports which was which. Its interface is one function, `run(project)`.

Its internals, in `AnalysisPipeline/`:

- **`Checkout`** reads the working tree into a `SourceSnapshot`: the revision, the text files git tracks or does not ignore, with their contents, and the symbolic links among them with their targets. It spawns git, without optional locks so that it only reads. The revision of a clean tree is its `HEAD` commit. A tree with uncommitted changes gets a revision made from that commit and a hash of its content, so a revision always identifies what was read.
- **One module per analysis** (`PackageInventoryAnalysis`, `ImportGraphAnalysis`, `ModuleSymbolsAnalysis`), each a pure `run` from the snapshot, and from the results of the analyses it reads, to a result in `results`. Their tests build a snapshot as a literal and need no checkout.

What is read and how it is analysed are one design. A new analysis that needs something else from the checkout, such as history or installed dependencies, reads it here, beside the analysis that uses it. There is one way to read a project, so there is no interface for swapping it.

- It runs for a project the caller has already resolved, so it needs DataStore and knows nothing of the config.
- **Now:** the pipeline names its analyses and passes each the results it reads. There are three, and two of them read the first, so there is no dependency graph yet. It reads the whole tree before asking DataStore anything, though a clean checkout whose results are all stored would need only its commit.
- **Next:** an analysis declares its inputs, and the pipeline works out the order. It answers "the result of analysis A on project P at revision R" on demand.
- Git objects suit most analyses: `git ls-tree` gives the tree, `git cat-file --batch` the contents, and `git log` the history, all without touching the working tree. Each file's blob id is a content hash, so per-file analyses can be keyed by it instead of by commit. Walking through history then recomputes only the files that changed, and a new analysis applies to old commits at the same cost.
- History is the exception, because its input is the commit graph up to R, not the tree.
- A snapshot holds every file's content in memory, and leaves out binaries and files over 1 MiB without telling the analyses. That is fine for the projects in view.
- Analyses:
  - **PackageInventory** (now): packages and their `exports`, source files and line counts, and the names a package's own files can import by: its package.json `imports` (`#lib/*`) and the `paths` of the tsconfig.json beside it (`@/*`). What a tsconfig inherits with `extends` is not followed.
  - **ImportGraph** (now): import and re-export statements with their resolved targets, imported names and whether they are type-only, using oxc's parser. A namespace import also lists the names read from its binding (`total` in `Order.total`, as a value, a type or an element), since a project whose imports are namespaces says nothing else about which names it uses. Relative specifiers, a package's own names and the project's own packages are resolved here; `oxc-resolver` can take over when a project needs more.
  - **ModuleSymbols** (now): every name declared at the top level of every source file, with its kind, its lines, the names it is exported under (its own, `default`, or the ones an `export { }` gives it), and what it is made from as written: the first function a variable's initialiser calls (`Schema.Struct`, `Layer.effect`), or the form of its value (a function, an object, or the type of a value that is written out), and what a class extends. It knows nothing of Effect or of any project's conventions. A lens can group by what is written without reading the source again. It parses each file again after ImportGraph has, which costs little at this size.
    - Not in it yet: what a module only re-exports, an `export default` of an expression, and which symbol uses which inside a module, which needs scopes. Uses across modules are in ImportGraph.
  - **AgentDocs** (now): what the project gives coding agents to read. Instruction files by name (AGENTS.md, CLAUDE.md and their variants) at any depth, the files they `@` import at any depth, the paths they mention that lead somewhere, and each skill in `.agents/skills` or `.claude/skills` with its frontmatter and every file, all by size in bytes. Which agent reads what, and when, is left to the views. What a document names outside the snapshot, such as a guide in node_modules, is read by `AgentFiles`, so this result depends on what is installed as well as on the revision.
  - **DependencyDocs** (now): the same, for each installed package: its instruction files, llms.txt and skills (`skills/` as well). Read from node_modules (Bun's or pnpm's store, or else its top level), and marked direct when a package.json of the project names it.
  - **History:** per-file changes following renames, and which files change together.
- **Lenses** are analyses about one project's conventions. The first is this template's module rules: a module and its private directory, imports that reach into another module's private directory, and `exports` against top-level modules.
- **Later:** an Effect lens covering services, layers, schemas, errors and HttpApi endpoints, read through the `effect-tsgo` language service, which needs a checkout with installed dependencies.

## Views

A view is one module in `apps/web/src/views`, such as `LineCounts`. The module exports its `kind` (a `ViewKind`: an id, a title, what it shows and the result kinds it reads), the query that loads its data, and its page. Its private directory holds the pure `derive` from the results it reads to the data it shows, and whatever else it draws with.

The page drives everything down to the read: it asks for the results it needs, derives from them in the browser and draws. Deriving and drawing are one concern, written together.

- **Now:** `LineCounts` (from PackageInventory), `ModuleDependencies` (from PackageInventory and ImportGraph), `ModuleInterfaces` (from PackageInventory, ModuleSymbols and ImportGraph), `AgentContext` (from AgentDocs) and `InstalledDocs` (from DependencyDocs).
- **What a view calls a module:** a source file that is neither a test nor a declaration file (`.d.ts`), named by its path with its extension. The stored results still list declaration files and what they import. The views leave both out, so an import by a declaration file is not a use.
- `ModuleInterfaces` lists each module's exported symbols, and its local ones when asked, which is the module's interface beside what is behind it. Each export says how many modules import it and from how far: nowhere, tests only, its own directory, its own package, or other packages. A row of choices above the table keeps a name, a kind, or one of those reaches.
  - An import is all that counts as a use. What a framework finds by its name or its place, such as a route's page or a function a generated declaration file hands on, reads as used from nowhere, and no rule corrects it.
  - A re-export counts as a use by the file that re-exports, and is not followed to whoever imports from that file.
- **A result or a view?** A computation that needs the checkout is an analysis. One that is too slow to redo for each page, or that several views want, is a stored result, which an analysis can compute from other results. Anything else belongs to the view.
- `Views` is the one list of the views there are. The project pages list from it, the app finds a view's page in it by the id in the address, and it does not compile until every listed view has a page. Adding a view is its module and its two lines there.
- A view is derived from results of one revision. `ViewKind.available` is the one rule for whether a view can be shown and at which revision: the newest that has every kind the view reads, at the kind's current version. The project pages and the loading of a view both use it, so a link to a view is never offered for something that cannot be shown.
- `ViewData` is what every view's query shares: it finds the project, takes the revision from `ViewKind.available`, reads the results at it and decodes each as its kind. A view that no revision can show fails with `ViewUnavailable`, which names the kinds that are missing, and a project there is not with `ProjectUnknown`.
- What a view reads is still written twice: in its kind, and as the reads its query makes. A read of a kind that is not in the list fails when it is asked for, not when it compiles.
- The browser downloads each result a view reads in full. The largest so far is about 100 KB. A view over a result too large for that can have a request of its own, as an exception.
- **Pure** does not mean slow to compute. Derived numbers such as fan-in, depth and cycles are computed when read and never stored, so they cannot fall out of step with their source. Effect's `Graph` module does the graph work.

## ProjectActions

The actions as an Effect RPC group, what the service does for each, and the one composition of the services behind them. The name is a placeholder.

- `ProjectActions` is the file a client imports: the group, the Schemas of what goes in and comes out, and `Client`, which holds one function for each action. `Client.layerHttp(origin)` reaches a service over HTTP.
- `ProjectActionsHandlers` is the file the service imports. `layer` is what each action does, over DataStore, ProjectCatalog and the AnalysisPipeline. `layerFiles({ directory })` is those handlers over the services a data directory holds. `layerClient` is `Client` calling the handlers in its own process, with no transport, which is how the tests of the handlers and of the web app call them.
- `ListProjects` gives every project, by name, with its root and what is stored for it.
- `AddProject` takes a name and a root and gives the project, or fails with `ProjectExists` or with `ProjectRejected` and the reason. It is the one action that is given a path, which is one on the machine the service runs on.
- `RemoveProject` removes the project and everything stored for it, since results are derived and nothing else would list them. It waits for an analysis of the project that is running. The checkout is not touched.
- `ReadResult` gives one stored result as JSON, by the id and version of its kind, the project and the revision. The service does not decode a result or know its kind. The web app decodes it through the kind's Schema, as DataStore does when it reads a file (`ResultKind.json` is the one codec for both).
- `AnalyzeProject` runs the AnalysisPipeline for a project by name and gives its report. The service resolves the name, so a client never names a path. It waits for the run, and runs one analysis of a project at a time. It fails with `ProjectUnknown`, or with `AnalysisFailed` when the checkout cannot be read.
- `DeleteRevision` removes everything stored for a project at one revision.
- Adding an analysis or a view changes no action.
- The group carries its own mount point: the path, HTTP as the protocol, and the serialization, so the service and every client agree.
- A client that cannot reach the service fails with Effect's `RpcClientError`, and each client says so in its own words.
- A service keeps the code it started with. A client built from newer code can ask for an action the running service does not have, and the answer is a defect, not an error a client reads. A page loads again by itself when the service is another build (see ServiceControl), and the command line is run from the source, so it is in step with `dev` after a restart and with `main` after a deploy.
- `AnalyzeProject` runs as a task on the service's `TaskBoard`: every client sees it, it carries on when whoever asked goes away, and the service waits for it before it stops.
- **Next:** progress streamed while the AnalysisPipeline works, and receipts.
- **Later:** an MCP server (`effect/ai`'s `McpServer`) as one more client, or as a second way into the same handlers.

## ServiceControl

Everything about running a service that is not what the service is for, in one package that knows nothing of projects, so that another tool could use it as it is. It follows the pattern of `ProjectActions`: one file a client imports, one the service imports.

- **An instance** is one running service: a home directory it alone writes to, and a port. `scripts/instances.ts` lists the instances, and nothing else starts a service. The entry always takes `--home` and `--port`, so leaving them out never starts a second one.
  - `main` runs the deployed build on port 4400. `dev` runs from source on 4401. `smoke` is a deploy's trial run of a new build. A script is about `dev` when no instance is named.
  - A home holds `data/`, `logs/` and `instance.json`, the record of the process that has it. The record only says where to find a service that does not answer. Whether one is running is asked of its port, and a second process is refused the home while the first is alive.
- **In the background.** `Instance.launch` starts the service detached, so it belongs to no terminal and anyone can stop or restart it. What it prints outside its log goes to `logs/output.log`.
- **`ServiceHost.run`** is the whole of a service's life: it takes the home, logs to it, serves the app's routes with the control actions beside them, and ends in order when asked. A restart starts the same command again and the new process waits for the old one to be gone.
- **`ServiceControl`** is the actions, as an RPC group at `/control`: `ReadStatus`, `StopService`, `RestartService`, `WatchTasks`, `ReadLog` and `FollowLog`. The scripts and the web app's Service page are both its clients.
- **`TaskBoard`** is the work the service does in the background. `run` makes work a task and waits for it. The task is listed while it runs and for a while after, with what it came to. Stopping closes the board: no more work is taken, and the service ends once what is running has, unless it is told `now`. Nothing is kept across a restart, and there is no queue: what needs doing can be worked out again from the checkouts and the store.
- **`ServiceLog`** writes every log line as JSON to `logs/service.log`, which is set aside once it reaches 5 MiB, with five full files kept. The files can be read at any time, and `ReadLog` and `FollowLog` serve them to clients.
- **A build** is the service as one file for Bun, with the web app's files, the packages that cannot be bundled (`oxc-parser`) and `build.json` beside it. Its id is when it was built (UTC) and its commit, and is written into both the service and the page.
  - `bun run deploy` checks, builds into `dist/`, starts the build as `smoke` and has it analyse this repository, puts it in `var/main/build`, and restarts `main`. A deploy that fails before the last step leaves `main` as it was.
  - The service says which build it runs and which is deployed, so a build that is waiting for a restart shows.
- **A page stays the build the service is.** The page names its build in a `<meta>`, and `GET /build` answers with the service's. `FreshPage` in the web app asks every few seconds and loads the page again when they differ, once per build. Nothing else in the app knows of it. The app takes no input that a reload would lose.
- **More than one interface.** `ProjectActions` and `ServiceControl` are each a list of actions with Schemas, served as RPC. The command line and the scripts word the same actions as commands. Another interface, such as MCP tools or an HTTP API, would be a third wording of the same lists over the same handlers, written by hand in the same order and with the same names.
- **Not yet:** the service listens on every address with no login, and now it can be stopped from a page. Binding it to the Tailscale address is the likely next step.

## WebApp

An `effect/ui` app using the kit's unstyled, accessible components, served by an Effect HTTP server. In `effect/ui`, components are Schemas with pure `init`, `update` and `view`. Its queries and commands call `ProjectActions.Client`, which is all of its I/O, and reach the service that served the page.

- **Now:** three kinds of page, one for each thing there can be none or many of, with the address saying which:
  - `/` lists the projects, each a link to its page, and adds one in a dialog.
  - `/projects/:project` lists a project's views and its stored data by revision. It has the actions on a project: analyse it, delete a revision or all of them, and remove it.
  - `/projects/:project/views/:view` is one view of a project. An id that is no view's is a page not found.
  - `/service` is the service itself: its build, its tasks, its log as it is written, and the buttons that stop and restart it. Every page links to it from the bar.
- A page that shows what is stored follows the service's tasks (`WatchTasks`), and asks again for what is stored whenever they change. So an analysis that anyone starts shows on a project's page while it runs and when it ends.
- Every page draws itself in a `PageFrame`: a bar with a breadcrumb `Trail` from the projects down to the page, and below it the only part that scrolls. Each crumb above the page is a link, and the page itself is the heading. A view's page (`ViewFrame`) adds the revision and a summary to the bar, and what steers the view in a row of its own below the bar, which stays in place too.
- A list of things that each have a page is a `LinkList`, and says so with a `Notice` when it is empty.
- Styles are written in TypeScript with StyleX, beside what they style, from the tokens of `ThemeTokens.css`. `components/` holds the parts that know nothing about projects, and `parts/` the ones that do.
- An action is an `effect/ui` Command (`AddProject`, `RemoveProject`, `AnalyzeProject`, `DeleteRevisions`). Each invalidates `StoredTag`, which every query of what is stored carries, so the page shows the change without being told what changed.
- A view with nothing to show links to its project's page, where it can be analysed.
- Every view is drawn as our own HTML and SVG, styled by tokens.
- Every table is a `Table`: a header that stays, rows of one line each, and optionally a row that names each group and a footer. A view adds its columns. Its columns are fixed where the rows shown can change, so nothing moves sideways.
- Text on one line is one size of one font, unless it is inside something with an edge of its own such as a tag. Rows are told apart by weight, indent, colour and rules, and never by size.
- Nothing has a `title` attribute, so nothing pops up under the pointer. What a short form leaves out, such as the rest of a revision, is in a `data-` attribute.
- **Next:** switching between the siblings of a crumb (another project, view or revision) without going up a level, and a page for one stored result.
- `WebBundle` bundles the browser entry with Bun's bundler, and `WebAssets` serves the files. The service run from source bundles when it starts. A build carries the files `WebBundle` wrote when it was made. There is no Vite and no server rendering yet. `effect/ui` also has a Vite plugin (`HtmlServerVite`) for server rendering and hot reloading, if that is wanted later.
- **Next:** the shell: a tree of packages, modules and symbols, a command palette, resizable panes.
- Third-party widgets attach through `Mount` or as custom elements, so a visualization library needs a core that works without a framework, not a React wrapper. Candidates, chosen per view:
  - **Graphs:** our own SVG over a layout from Effect's `Graph` or ELK, Cytoscape.js, or sigma.js for very large graphs.
  - **Charts:** ECharts, Observable Plot (plain SVG, styled by CSS), or TanStack Charts if it has a framework-free core.
  - **Hierarchies:** `d3-hierarchy` layouts drawn as our own SVG.
  - **Source:** Shiki, or CodeMirror through a `Mount`.
  - **Tables:** the kit's `VirtualGrid` and `VirtualList`.

## ThemeTokens

A small, fixed set of tokens, as CSS custom properties, which every style uses. It is inspired by shadcn's semantic tokens.

- **Colour** is semantic, never literal: background, foreground, muted, surface, border, accent, and status colours. Charts have categorical and sequential ramps. The kinds of symbol have a colour each, chosen to be read as text. There are light and dark sets.
- **Spacing, type, radius and density** each have a scale. Nothing is sized ad hoc.
- Each component has its own CSS, written only in tokens. That CSS adapts a visualization library to the tokens, not the reverse.
- Libraries that draw to canvas or WebGL cannot read CSS variables. A bridge reads the computed tokens into each library's theme object.

## Entry points

Two commands, each an Effect CLI command of its own and each named for what it starts. One is the service and the other is a client of it.

- **`apps/server`**: the service. An HTTP server with the actions at their own path and the web app at every other address. It keeps its data in the home it is started with, and it is the only process that reads a checkout or that directory. The scripts start it, as [ServiceControl](#servicecontrol) says.
- **`apps/cli`**: one command with a subcommand for each thing to ask. `bun run analyze <project>` asks the service to analyse a project and prints the report. `bun run project list`, `project add <name> <root>` and `project remove <project>` manage the projects, and `add` resolves a relative root against where it is typed. `--service` says where the service is. Unless told it is `dev`, at `http://localhost:4401`, so that what is run from the source does not reach `main` without saying so. With no service running it says so and does nothing.
- Whoever can reach the service's port can analyse a project, remove what is stored, and add as a project any checkout the service can read. That is the tailnet, and the data is a cache.
- **Next:** `show` a subject as Markdown for agents.

## Receipts

Every module logs the actions it takes, with what they acted on: what the AnalysisPipeline read from a checkout and computed or found in DataStore, what the service listed and read, and what failed and why.

- An action is one `Effect.logInfo` line, annotated with `module` and with what it acted on, such as `project`, `revision` and `kind`. A module's functions are `Effect.fn("Module.function")` spans.
- **Now:** the lines go to the console of the service, and nothing keeps them.
- AnalysisPipeline and DataStore each log the same step from their own side (`result computed` and `result stored`). That is two lines per result, and it may be worth giving one of them the say.

## Prior art

`../codebase-map` was an earlier one-shot tool. These parts are worth salvaging as ideas, not as structure:

- reading git churn;
- matching each test to its module;
- the `effect-tsgo` language-service client that reads service and layer types by hover.

Its view code is tightly coupled to its analysis. Here the two meet only at stored results.

## Open questions

- How a revision is read: the working tree as now, git objects or worktrees, and when each one.
- How analyses that need installed dependencies get a checkout.
- Whether an analysis should be told what the snapshot left out.
- How an analysis declares its inputs, so that the pipeline need not name each one.
- DataStore's address design beyond one revision per result, how it clears old entries, and whether `entries` needs an index once reading every stored file is too slow.
- Whether a view's reads can be written once, so that its kind and its query cannot disagree.
- When a result is large enough that a view should not download it whole.
- Where the data directory is by default, and what else a project's record should hold.
- Whether the receipts need to outlast the console.
- How `bun run dev` can see a stylesheet change, and whether the browser should reload itself after a restart.
- Whether `analyze` should start a service when none is running.
- The dev setup: Bun's bundler as now, or Vite for hot reloading and server rendering.
