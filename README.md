# module-viewer

A local dev tool that shows what a TypeScript codebase is made of: its packages, modules and symbols, how they depend on each other, how big they are, and how they have changed.

- [VISION.md](VISION.md): what it is for.
- [ARCHITECTURE.md](ARCHITECTURE.md): a map of its parts and how they meet.
- [AGENTS.md](AGENTS.md): the rules for working on it, and its checks.

## Use

```bash
bun install
bun run deploy                       # check, build and install the source as it is, and (re)start main as it
bun run dev                          # (re)start dev from the source as it is
bun run status                       # what each instance is doing
bun run project add shop ../shop     # have a running service take on a git checkout as a project
bun run project list
bun run analyze shop                 # ask the service to analyse a project
bun run project remove shop          # forget the project and everything stored for it
```

The service runs in the background as an instance, which `scripts/instances.ts` lists. `main` (port 4400) runs the deployed build and is the one in use. `dev` (port 4401) runs from source, to try a change first. Each keeps its projects, results and logs in its own home under `var/`.

Nothing reaches `main` unless told to. The commands above ask `dev`, and `--service http://localhost:4400` has them ask `main`. The commands below are about `dev` when no instance is named.

```bash
bun run start [instance]             # start it, unless it is running (dev when none is named)
bun run stop [instance]              # stop it, once its tasks have ended (--now does not wait)
bun run restart [instance]           # hand over to a new process, or start it
bun run logs [instance] [-n 40] [-f] # its log, from its files, and following it
bun run copy-data                    # replace dev's data with a copy of main's
bun run build                        # make a build in dist/ without deploying it
```

The service is the one process that reads a checkout or its home. The web app and the command line are its clients, and a project can be added and removed from either. The web app's Service page shows the build, the tasks and the log, and can stop or restart the service.

The service listens on every address, with no login. Whoever can reach its port can analyse, delete what is stored, stop it, and add as a project any checkout it can read. That is the tailnet, and the data is a cache.

## Commands

```bash
bun run check     # format check, lint and type check of the whole repo
bun run fix       # format and lint autofix
bun run knip      # unused files, exports and dependencies
bun run test      # every package's tests in one Vitest run
```
