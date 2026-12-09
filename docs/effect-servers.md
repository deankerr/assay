# Effect for servers

Modules for serving HTTP and RPC, and for the storage, auth and telemetry around them. Subpath modules are imported by name, e.g. `import { HttpRouter } from "effect/http"`, and their source is under `node_modules/.bun/node_modules/effect/src/<subpath>/`. `BunHttpServer` in `@effect/platform-bun` runs them on Bun.

## Typed APIs

- **HttpApi** (`effect/http-api`): an API defined as data: `HttpApi`, `HttpApiGroup` and `HttpApiEndpoint` with Schema payloads, responses and errors. The same definition drives the server (`HttpApiBuilder`), a typed client (`HttpApiClient`) and documentation (`OpenApi.fromApi`, `HttpApiScalar`).
- **HttpApiSecurity**, **HttpApiMiddleware**: `bearer`, `apiKey` and `basic` security schemes, and middleware that provides the authenticated user to handlers.
- **HttpApiError**: ready-made error responses such as `NotFound`, `BadRequest` and `Conflict`, plus RFC 9457 problem details.
- **Rpc**, **RpcGroup**, **RpcServer** (`effect/rpc`): typed procedures served over HTTP, WebSocket, stdio or a worker, with streaming responses. `RpcServer.layerHttp`.
- **GraphQL** (`effect/graphql`): typed GraphQL schemas and resolvers.

## Plain HTTP (`effect/http`)

- **HttpRouter**: routes and middleware without a typed API definition. `add`, `route`, `prefixPath`, `schemaJson`, `schemaPathParams`. `toWebHandler` turns a router into a `Request => Response` function for any host.
- **HttpServerRequest**: `schemaBodyJson`, `schemaSearchParams`, `schemaHeaders`, `schemaCookies`, `schemaBodyMultipart`.
- **HttpServerResponse**: `json`, `text`, `html`, `file`, `stream`, `redirect`, `setCookie`.
- **HttpMiddleware**: `cors`, `compression`, `logger`, `tracer`, `rateLimit`, `xForwardedHeaders`.
- **HttpStaticServer**: serves a directory of files.
- **Multipart**, **Cookies**, **Etag**: uploads with size limits, cookie handling, ETag generation.
- **HttpServer**: `serve`, and `layerTestClient` for testing a server through an HttpClient.

## Storage

- **SqlClient** (`effect/sql`): tagged-template queries with parameters escaped, and transactions. Database drivers are separate `@effect/sql-*` packages.
- **SqlSchema**, **SqlResolver**, **SqlModel**: typed query results (`findOne`, `findAll`), batched lookups (`findById`), and repositories generated from a model.
- **Model** (`effect/schema`): one class describing a table's select, insert, update and JSON variants. `GeneratedByDb`, `Sensitive`, `DateTimeInsert`, `UuidV7Insert`.
- **Migrator** (`effect/sql`): migrations from a directory (`fromGlob`) or a record.
- **KeyValueStore**, **Redis** (`effect/persistence`): key-value storage in memory, on disk, in SQL or in Redis.
- **PersistedQueue** (`effect/persistence`): a durable work queue with dead letters, in memory, SQL or Redis.

## Auth and secrets

- **Jwt**, **Jwk**, **Jwks** (`effect/jose`): `sign`, `verify`, `verifyWithKeySet`, and JWE encryption.
- **Password** (`effect/crypto`): password hashing and verification in PHC format.
- **SecureRandom** (`effect/crypto`): `uuidV7Unsafe`, `ulidUnsafe` and random bytes for ids and tokens.
- **RateLimiter** (`effect/persistence`): per-key request limits, in memory or Redis.

## Telemetry

- **Logging**: `Effect.log`, `logDebug`, `logWarning`, with `annotateLogs` for structured fields and `withLogSpan` for durations. **Logger** sets the format (`consoleJson`, `consoleLogFmt`, `batched`), and **References** holds runtime settings such as `MinimumLogLevel` and `TracerEnabled`.
- **Tracing**: `Effect.fn("name")` and `Effect.withSpan` create spans; `annotateCurrentSpan` adds attributes.
- **Metric**: `counter`, `gauge`, `histogram`, `timer`, with attributes per series.
- **Otlp**, **PrometheusMetrics** (`effect/observability`): export traces, logs and metrics over OTLP, or serve metrics in Prometheus format with `PrometheusMetrics.layerHttp`.
- **ErrorReporter**: forwards failures to an error tracker. `Effect.withErrorReporting`.
