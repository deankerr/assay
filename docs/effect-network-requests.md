# Effect for network requests

Modules for calling other services over HTTP, RPC, GraphQL and sockets, and for coping with their failures. Subpath modules are imported by name, e.g. `import { HttpClient } from "effect/http"`, and their source is under `node_modules/.bun/node_modules/effect/src/<subpath>/`.

## HTTP client (`effect/http`)

- **HttpClient**: `get`, `post` and the other methods. Combinators wrap a client once for every request it makes:
  - `filterStatusOk` fails on non-2xx responses.
  - `retryTransient` retries network errors and 408, 429, 500, 502, 503 and 504 responses on a Schedule, and `retryAfterAtMost` honours `Retry-After`.
  - `mapRequest` adds a base URL or authentication to every request.
  - `withRateLimiter`, `withCircuitBreaker`, `timeout`, `followRedirects`.
- **HttpClientRequest**: `bodyJson`, `schemaBodyJson`, `bearerToken`, `setUrlParams`, `prependUrl`, `acceptJson`, `bodyFormData`, `bodyStream`.
- **HttpClientResponse**: `schemaBodyJson` decodes the body, `matchStatus` branches by status code, `stream` reads the body as a Stream, `links` parses the `Link` header for pagination.
- **FetchHttpClient**: `layer` provides an HttpClient backed by `fetch`.
- **Headers**: `parseRetryAfter`, `retryAfterDuration`, `parseLink`, and `redact` to hide credentials in logs.
- **Url**, **UrlParams**: immutable edits to URLs and query strings. `setPathname`, `modifyUrlParams`, `redactUrl`.

## Typed clients for typed APIs

- **HttpApiClient** (`effect/http-api`): a fully typed client generated from an `HttpApi` definition shared with the server. See `effect-servers.md`.
- **RpcClient** (`effect/rpc`): calls an `RpcGroup` over HTTP, WebSocket or a worker. `layerProtocolHttp`, `layerProtocolSocket`.
- **GraphQLClient** (`effect/graphql`): typed GraphQL queries and subscriptions. `pages` and `items` follow paginated connections.

## Streams and sockets

- **Sse** (`effect/encoding`): server-sent events. `decode`, and `decodeDataSchema` for typed event payloads. Used for streaming APIs.
- **Ndjson** (`effect/encoding`): newline-delimited JSON over a stream. `decodeSchema`, `duplex`.
- **Socket** (`effect/socket`): WebSocket and TCP connections as Effect values. `fromWebSocket`, `layerWebSocket`.

## Coping with other services

- **Schedule**: retry and polling policies. `exponential`, `spaced`, `jittered`, `recurs`, `upTo`, combined with `Effect.retry` and `Effect.repeat`.
- **ExecutionPlan**: ordered fallbacks, each with its own attempts and schedule, e.g. a primary endpoint then a backup. `Effect.withExecutionPlan`.
- **RateLimiter** (`effect/persistence`): fixed or sliding window limits per key, in memory or Redis.
- **CircuitBreaker** (`effect/persistence`): stops calling a failing service for a while. `consecutive` or `rate` failure policies.
- **Cache**: dedupes concurrent lookups and caches results with a TTL. `get`, `refresh`, `invalidate`.
- **PersistedCache** (`effect/persistence`): a Cache backed by durable storage, so results survive restarts.
- **RequestResolver**: batches and dedupes individual lookups into bulk calls, DataLoader style. `makeGrouped`, `batchN`, `withCache`.

## Credentials and addresses

- **Jwt** (`effect/jose`): `sign`, `verify`, `verifyWithKeySet` against a JWKS, and `decodeUnverified` to inspect a token.
- **Redacted**: keeps API keys out of logs. `Config.Redacted` reads one from the environment.
- **Dns**, **IpNetwork**, **Host** (`effect/net`): DNS lookups, CIDR checks such as `contains`, host and port parsing.
