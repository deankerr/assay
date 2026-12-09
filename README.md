# module-viewer

A local dev tool that shows what a TypeScript codebase is made of: its packages, modules and symbols, how they depend on each other, how big they are, and how they have changed.

- [VISION.md](VISION.md): what it is for.
- [ARCHITECTURE.md](ARCHITECTURE.md): its modules and how they fit together.
- [AGENTS.md](AGENTS.md): code conventions and checks.

## Use

Projects are listed in `module-viewer.jsonc`.

```bash
bun install
bun run viewer analyze iirc-network   # analyse a project and store the results in data/
bun run serve                         # serve the web app over the stored results
```

## Commands

```bash
bun run check     # format check, lint and type check of the whole repo
bun run fix       # format and lint autofix
bun run knip      # unused files, exports and dependencies
bun run test      # every package's tests in one Vitest run
```
