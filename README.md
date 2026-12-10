# module-viewer

A local dev tool that shows what a TypeScript codebase is made of: its packages, modules and symbols, how they depend on each other, how big they are, and how they have changed.

- [VISION.md](VISION.md): what it is for.
- [ARCHITECTURE.md](ARCHITECTURE.md): its modules and how they fit together.
- [AGENTS.md](AGENTS.md): code conventions and checks.

## Use

Projects are listed in `module-viewer.jsonc`.

```bash
bun install
bun run serve                  # the service: performs the actions and serves the web app
bun run dev                    # the same, restarted whenever its code or the web app's changes
bun run analyze iirc-network   # ask the running service to analyse a project
```

The service is the one process that reads a checkout and the data directory. The web app and `analyze` are its clients.

## Commands

```bash
bun run check     # format check, lint and type check of the whole repo
bun run fix       # format and lint autofix
bun run knip      # unused files, exports and dependencies
bun run test      # every package's tests in one Vitest run
```
