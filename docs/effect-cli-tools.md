# Effect for command-line tools

Modules for programs that parse arguments, talk to a terminal, and work with local files and processes. Subpath modules are imported by name, e.g. `import { Command } from "effect/cli"`, and their source is under `node_modules/.bun/node_modules/effect/src/<subpath>/`. `BunServices.layer` from `@effect/platform-bun` provides FileSystem, Path, Terminal, Stdio and ChildProcessSpawner.

## Arguments and prompts (`effect/cli`)

- **Command**: commands with typed flags and arguments, and a handler. `make`, `withSubcommands`, `withDescription`, `withExamples`, `run`. `wizard` fills a command in interactively.
- **Flag**, **Argument**: typed inputs that parse as they are read. `String`, `Int`, `Literals`, `File`, `FileText`, `FileSchema`, `Directory`, `Redacted`, `KeyValuePair`; `optional`, `withDefault`, `withAlias`, `variadic`. `withFallbackConfig` reads a missing flag from the environment, `withFallbackPrompt` asks for it.
- **Prompt**: interactive input. `String`, `Password`, `Confirm`, `Select`, `MultiSelect`, `AutoComplete`, `Toggle`, `Date`, `File`; `all` asks several in turn.
- **GlobalFlag**: the built-in `--help`, `--version`, `--completions` and `--log-level`, and flags shared by every subcommand.

## Output

- **Console**: `log`, `error`, `table`, `group` and `withGroup` for indented sections, `time` and `withTime`.
- **Logger**: log output formats, chosen per program. `consolePretty`, `consoleLogFmt`, `consoleJson`; `layer` installs one. `LogToStderr` keeps logs off stdout so the program's output stays pipeable. `toFile` writes logs to a file.
- **Terminal**: `readLine`, `readInput` for key presses, `display`, and the terminal `columns` and `rows`.
- **Stdio**: `args`, `stdin`, and `stdoutIsTerminal` for deciding between plain and decorated output.

## Files and paths

- **FileSystem**: `readFileString`, `writeFileString`, `exists`, `makeDirectory`, `readDirectory`, `copy`, `rename`, `remove`, `stat`, `glob`, `watch`. `stream` and `sink` read and write a file as a Stream. `makeTempDirectoryScoped` and `makeTempFileScoped` clean up after themselves.
- **Path**: `join`, `resolve`, `relative`, `basename`, `extname`, `fromFileUrl`. `resolveWithin` refuses paths that escape a root directory.
- **Glob**, **PathFilter**, **IgnoreFile**: glob matching without touching the disk, ordered include and exclude rules, and `.gitignore` or `.dockerignore` parsing into a PathFilter.
- **UserDirectories** (`effect/persistence`): the platform's config, data and cache directories for an application.
- **KeyValueStore** (`effect/persistence`): small persistent state. `layerFileSystem` keeps it in a directory; `toSchemaStore` types the values.

## Processes (`effect/process`)

- **ChildProcess**: commands as values. ``ChildProcess.make`git status` ``, `make("git", ["log"])`, `setCwd`, `setEnv`, `pipeTo` to pipe one into another.
- **ChildProcessSpawner**: runs them. `string` and `lines` collect output, `streamLines` streams it, `exitCode` waits for the result, `spawn` returns a handle with `stdout`, `stderr` and `kill`.
- **CommandLine**: `quote` and `join` build shell-safe command strings; `display` shows a command for logs.

## File formats (`effect/encoding`)

- **Yaml**, **Toml**, **Jsonc**, **Json5**, **Ini**: `parse`; Yaml also has `stringify`.
- **Csv**, **Ndjson**: `decodeString` and `encodeString`, and `decodeSchema` for typed rows.
- **Tar**, **Zip**: build archives with `file` and `directory`; `decode` reads them.

## Versions, sizes and changes

- **SemVer**: `parse`, `format`, `Order`, `bumpMinor` and the other bumps, `isPrerelease`.
- **SemVerRange**: npm-style ranges such as `^1.2` and `~1.2.3`. `matches`, `maxSatisfying`.
- **ByteSize**: `fromString("10 MiB")`, `megabytes(5)`, `format` for human-readable sizes.
- **TextDiff**: `diff`, `lines`, `unified` for showing changes, `apply` to apply them.
- **Digest** (`effect/crypto`): `sha256` and friends, for content hashes and cache keys.

## Testing (`effect/testing`)

- **TestConsole**: captures output for assertions. `logLines`, `errorLines`.
- **TestTerminal**: scripted input. `inputText`, `inputKey`, `output`.
