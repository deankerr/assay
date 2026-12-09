# Bun runtime APIs

Bun's own APIs, beyond Node compatibility and web standards. Most are on the `Bun` global; a few are `bun:` modules or import attributes. Docs are in `node_modules/.bun/node_modules/bun-types/docs/`, mostly `runtime/<topic>.mdx`, and types are in `bun-types/bun.d.ts`. Where Effect has an equivalent it is noted as "Effect:"; either can be used.

## Files and data formats

- **`Bun.file`**, **`Bun.write`**: lazy file handles that are `Blob`s. `.text()`, `.json()`, `.bytes()`, `.stream()`, `.exists()`, `.delete()`, and `.writer()` for incremental writes. `Bun.write` copies between files, responses and blobs. Effect: FileSystem.
- **`Bun.Glob`**: fast glob matching and directory scanning. `scan`, `match`. Effect: Glob, `FileSystem.glob`.
- **`Bun.YAML`**, **`Bun.TOML`**, **`Bun.JSON5`**, **`Bun.JSONC`**, **`Bun.XML`**: `parse`, and `stringify` for some. Effect: `effect/encoding`.
- **`Bun.JSONL`**: newline-delimited JSON, with a streaming parser.
- **`Bun.markdown`**: GFM Markdown to HTML (`html`), React elements (`react`) or custom output (`render`). Marked unstable.
- **`Bun.Archive`**: create, read and extract tar archives, in memory or to disk. Effect: Tar.
- **`Bun.Image`**: decode, resize, rotate and re-encode JPEG, PNG, WebP, HEIC and AVIF, Sharp-style. `Bun.file("a.jpg").image().resize(400, 400).webp().write("a.webp")`.
- **Import attributes**: import non-code files directly, parsed at build time. `with { type: "toml" }`, `"yaml"`, `"json5"`, `"xml"`, `"text"`, `"md"`, `"sqlite"`, and `"file"` for a path to an asset.
- **Compression**: `gzipSync`, `gunzipSync`, `deflateSync`, `inflateSync`, `zstdCompress` and `zstdDecompress` with sync variants.
- **Streams**: `readableStreamToText`, `readableStreamToJSON`, `readableStreamToBytes`, `readableStreamToArray` and others. `ArrayBufferSink` builds binary output incrementally.

## Processes and the shell

- **`$`** (Bun shell): cross-platform shell scripting in a template literal, with interpolated values escaped. ``await $`ls ${dir}`.text()``, `.json()`, `.lines()`, `.quiet()`, `.nothrow()`, `.cwd()`, `.env()`. Built-in `ls`, `cd`, `rm`, `mkdir` and others work on Windows. Effect: ChildProcess.
- **`Bun.spawn`**, **`Bun.spawnSync`**: child processes with streamed stdin, stdout and stderr, IPC between Bun processes, `timeout`, `signal`, and a `terminal` option that attaches a pseudo-terminal (PTY) for interactive programs. Effect: ChildProcessSpawner.
- **`Bun.which`**: find an executable on the PATH.
- **`Bun.openInEditor`**: open a file in `$VISUAL` or `$EDITOR`, at a line and column.

## Terminal output

- **`Bun.stringWidth`**: displayed width of a string, aware of ANSI codes, emoji and wide characters.
- **`Bun.stripANSI`**, **`Bun.wrapAnsi`**, **`Bun.sliceAnsi`**: remove, wrap and truncate text containing ANSI codes, replacing the `strip-ansi`, `wrap-ansi` and `cli-truncate` packages.
- **`Bun.color`**: convert colours between CSS, hex, RGB and ANSI escape codes for 16, 256 or 16 million colours.
- **`Bun.inspect`**: format any value as `console.log` would, to a string. `Bun.inspect.table` formats tabular data.
- **`Bun.enableANSIColors`**: whether stdout supports colour.

## HTTP and networking

- **`Bun.serve`**: HTTP server with a `routes` table (static paths, `:params`, wildcards, per-method handlers, static `Response`s), WebSockets with pub/sub topics, TLS, HTTP/2 and HTTP/3, Unix sockets, `server.reload` for hot route reloading, `server.timeout` and `server.requestIP` per request, and `pendingRequests` and `subscriberCount` metrics. Effect: HttpServer, run on Bun by `BunHttpServer`.
- **HTML imports**: `import page from "./index.html"` used as a route in `Bun.serve` bundles the page's scripts and styles, with hot reloading in development. A full-stack app with no separate bundler.
- **`fetch` extensions**: `proxy`, `unix` sockets, `tls` options, and verbose logging. `Bun.FetchSession` shares connection settings and a keep-alive pool across many requests. Effect: HttpClient.
- **`Bun.Cookie`**, **`Bun.CookieMap`**: parse and serialize cookies; `request.cookies` in `Bun.serve`.
- **`Bun.CSRF`**: `generate` and `verify` CSRF tokens.
- **`HTMLRewriter`**: transform HTML as a stream using CSS selectors, e.g. to rewrite links or inject tags.
- **`Bun.listen`**, **`Bun.connect`**: TCP servers and clients. **`Bun.udpSocket`**: UDP.
- **`Bun.dns`**: `lookup`, `prefetch`, `getCacheStats`. Effect: Dns.
- **`Bun.WebView`**: a headless browser built in. `navigate`, `click`, `evaluate`, `screenshot`, without Puppeteer or Playwright.

## Databases and storage

- **`bun:sqlite`**: a synchronous SQLite driver. Prepared statements, transactions, and `.as(Class)` to map rows.
- **`Bun.sql`**, **`Bun.SQL`**: tagged-template SQL for PostgreSQL, MySQL, MariaDB and SQLite, with pooling and transactions. Effect: SqlClient.
- **`Bun.redis`**, **`Bun.RedisClient`**: a Redis and Valkey client, with pub/sub.
- **`Bun.s3`**, **`Bun.S3Client`**: S3-compatible object storage, with files that behave like `Bun.file`. `presign` for signed URLs.
- **`Bun.secrets`**: store credentials in the operating system's keychain or credential manager. `get`, `set`, `delete`. Suited to CLI login tokens.

## Hashing, ids and security

- **`Bun.password`**: `hash` and `verify` with argon2 or bcrypt. Effect: Password.
- **`Bun.hash`**: fast non-cryptographic hashes (Wyhash, CRC32, xxHash and others) for cache keys and sharding.
- **`Bun.CryptoHasher`**, **`Bun.sha`**: incremental cryptographic hashes and HMAC. Effect: Digest.
- **`Bun.randomUUIDv7`**, **`Bun.randomUUIDv5`**: time-ordered and name-based UUIDs. Effect: SecureRandom.

## Scheduling and time

- **`Bun.cron`**: run a callback on a cron schedule in-process, or register an OS-level job that runs a module and survives restarts. `Bun.cron.parse` gives the next occurrence. Effect: Cron, `Schedule.cron`.
- **`Bun.sleep`**, **`Bun.sleepSync`**, **`Bun.nanoseconds`**.

## Comparing and inspecting values

- **`Bun.deepEquals`**: structural equality, optionally strict. **`Bun.deepMatch`**: whether an object contains a subset.
- **`Bun.peek`**: read a promise's value synchronously if it has already settled.
- **`Bun.escapeHTML`**: escape text for HTML.

## Building and shipping

- **`bun build --compile`**: a single standalone executable, cross-compiled for other platforms, with embedded assets (`Bun.embeddedFiles`), embedded SQLite databases and bytecode for faster start-up. `Bun.isStandaloneExecutable` detects it at run time.
- **`bun check`**: a built-in TypeScript 7 type checker that reads `tsconfig.json`. When `package.json` has a `check` script, `bun check` runs that script instead; `--no-script` forces the built-in checker.
- **`Bun.build`**: the bundler as an API, with plugins, `define` constants, and macros (`with { type: "macro" }`) that run functions at bundle time and inline the result.
- **`Bun.Transpiler`**: transpile TypeScript and JSX, or scan a file's imports and exports, without bundling.
- **`Bun.plugin`**: runtime plugins for custom loaders and module resolution.
- **`Bun.FileSystemRouter`**: Next.js-style routes resolved from a directory of files.
- **`Bun.resolveSync`**: resolve a module specifier the way an import would.

## Runtime and environment

- **`Bun.env`**: environment variables, with `.env`, `.env.local` and `.env.<NODE_ENV>` loaded automatically. Effect: Config.
- **`Bun.main`**, **`import.meta.main`**: whether this file is the entry point. `import.meta.dir`, `import.meta.file` and `import.meta.path` for the current file.
- **`Bun.version`**, **`Bun.revision`**: the running Bun version and commit.
- **Workers**: `new Worker()` with shared I/O, `preload`, and `smol` mode for lower memory use. Effect: Worker.
- **`Bun.ModuleGraph`**: run many isolated instances of one app in a single process, each with its own module state and globals, e.g. one per tenant.
- **`bun:ffi`**: call native C libraries; `bun:ffi`'s `cc` compiles and runs C source directly.
- **Low level**: `Bun.mmap`, `Bun.gc`, `Bun.generateHeapSnapshot`, `Bun.allocUnsafe`, and `bun:jsc` for `serialize`, `deserialize` and memory estimates.
