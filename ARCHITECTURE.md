# Architecture

A map of the parts and how they meet. Each part's own file says what it offers. [VISION.md](VISION.md) says what the project is for.

## Shape

One long-running process, the service, does everything that touches a project. `ProjectActions` is the list of what can be done to projects, and is the interface of the tool. The web app, the command line and the scripts are clients, and none of them reads a checkout or the service's data itself.

```
   apps/web ────┐                    ┌─► ProjectCatalog    (the projects there are)
   apps/cli ────┼─► ProjectActions ──┼─► AnalysisPipeline  (reads a checkout, writes results)
                │   (apps/server     │          │
                │    performs them)  └─► DataStore ◄───────┘
                │
   scripts ─────┴─► ServiceControl ────► the service itself (status, tasks, log, stop, restart)
```

```
apps/
  server/              the service: performs the actions and serves the web app, from source or as a build
  cli/                 a client on the command line: `analyze` and `project`
  web/                 the browser app, a client. `views/` has one module per view

packages/
  domain/              the terms the rest is written in: Project, Revision, ResultKind, ResultEntry
  results/             the Schema of each kind of result: the contract between an analysis and a view
  project-actions/     what a client may ask (ProjectActions) and what the service does for each (ProjectActionsHandlers)
  analysis-pipeline/   reads a checkout and brings its results up to date. Every analysis is internal to it
  data-store/          where results are kept
  project-catalog/     the projects there are
  service-control/     running a service: instance, log, tasks, builds and control actions. Knows nothing of projects

scripts/               starting, stopping, building and deploying the instances that `instances.ts` lists
var/                   one home per instance: its data, its logs, and for `main` the deployed build (not in git)
```

- `ProjectActionsHandlers` is the one place the services are put together.
- The service runs one analysis of a project at a time, as a task on its `TaskBoard`. Every client sees the task, and it carries on when whoever asked goes away.
- Adding an analysis or a view changes no action.

## From a checkout to a view

```
checkout ─► Checkout ─► SourceSnapshot ─► analyses (pure) ─► DataStore ─► ViewData ─► view: derive, draw
```

- **Revision:** what was read. A clean checkout is its `HEAD` commit. One with uncommitted changes is that commit and a hash of what was read, so a revision always identifies its content.
- **Result kind:** an id, a version and a Schema, in `results`. A result is stored under its kind, version, project and revision. It is a cache entry: it can always be recomputed, and one that no longer decodes is a miss.
- **AnalysisPipeline** reads the checkout, returns what DataStore already has for the revision, and computes the rest. Reading and analysing are one package, because what is read is decided by what the analyses need. Past the reading, each analysis is a pure `run` from the snapshot and from other analyses' results.
- **A view** reads the results of one revision. `ViewKind.available` picks it: the newest revision that has every kind the view reads, at its current version. The project pages and the loading of a view both use it, so a view is never offered for a revision that cannot show it.
- **Pure is not slow.** A view derives in the browser, and numbers such as fan-in and cycles are computed when read and never stored, so they cannot fall out of step with their source.
- **Removing is by revision**, because a view needs every result it reads from one revision. Removing a project removes its results, because they are derived and nothing else would list them.
- **A project's name and root do not change.** That is a removal and an addition, because the name is what results are stored under.

## Instances and builds

- `scripts/instances.ts` lists the instances: `main` (4400) runs the deployed build and is the one in use, `dev` (4401) runs from source, and `smoke` is a deploy's trial run of a new build. Each has its own home under `var/`, which only it writes.
- A service runs detached, so anyone can stop or restart it. Whether one is running is asked of its port. `instance.json` only says where to find one that does not answer.
- A build is the service bundled for Bun with the web app's files beside it. Its id is when it was built and its commit. A deploy checks, builds, has `smoke` analyse this repository, installs the build and restarts `main`, and leaves `main` as it was if any step before the last fails.
- An open page reloads itself when the service is another build (`FreshPage`), so a page and its service are always the same code.
- `ProjectActions` and `ServiceControl` are each a list of actions with Schemas, served as RPC. The command line and the scripts word the same actions as commands. Another interface, such as MCP, would be one more wording over the same handlers.
