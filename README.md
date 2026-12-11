# module-viewer

A local dev tool that shows what a TypeScript codebase is made of: its packages, modules and symbols, how they depend on each other, how big they are, and how they have changed.

- [VISION.md](VISION.md): what it is for.
- [ARCHITECTURE.md](ARCHITECTURE.md): its modules and how they fit together.
- [AGENTS.md](AGENTS.md): code conventions and checks.

## Use

```bash
bun install
bun run serve                        # the service: performs the actions and serves the web app
bun run dev                          # the same, restarted whenever its code or the web app's changes
bun run project add shop ../shop     # have the running service take on a git checkout as a project
bun run project list
bun run analyze shop                 # ask the service to analyse a project
bun run project remove shop          # forget the project and everything stored for it
```

The service keeps the projects and their results in its data directory: `data` where it is started, or wherever `MODULE_VIEWER_DATA` says. It is the one process that reads a checkout or that directory. The web app and the command line are its clients, and a project can be added and removed from either.

## Commands

```bash
bun run check     # format check, lint and type check of the whole repo
bun run fix       # format and lint autofix
bun run knip      # unused files, exports and dependencies
bun run test      # every package's tests in one Vitest run
```
