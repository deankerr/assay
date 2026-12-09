# Effect for coordinating work

Modules for running things concurrently, sharing resources between them, and tracking long-lived jobs and entities. Subpath modules are imported by name, e.g. `import { Workflow } from "effect/workflow"`, and their source is under `node_modules/.bun/node_modules/effect/src/<subpath>/`.

## Limiting concurrency

- **Semaphore**: at most n operations at once. `withPermits`, `withPermit`, `withPermitsIfAvailable`, `resize`. `Effect.forEach(items, f, { concurrency: n })` covers the simple case without one.
- **PartitionedSemaphore**: one permit pool shared fairly across keys, e.g. so one tenant can't take every slot.
- **Latch**: a gate that operations wait on until it opens. `open`, `close`, `whenOpen`, `await`.

## Passing values between fibers

- **Deferred**: a value that one fiber sets once and others wait for. `make`, `succeed`, `fail`, `await`.
- **Queue**: work queues. `bounded`, `dropping`, `sliding`, `unbounded`; `offer`, `take`, `takeAll`, `end`.
- **PubSub**: broadcast to every subscriber. `publish`, `subscribe`.
- **SubscriptionRef**: shared state with a `changes` stream of every update.
- **TxRef**, **TxHashMap**, **TxQueue** and the other `Tx*` modules: software transactional memory, for updating several pieces of state atomically. `Effect.tx`.

## Background fibers

- **FiberSet**: many background fibers, all interrupted when their scope closes. `run`, `join`, `awaitEmpty`.
- **FiberMap**: background fibers by key; running a key again interrupts the previous fiber. One job per entity.
- **FiberHandle**: at most one background fiber; a new run replaces the old one. Latest wins.
- All three have `runtime` and `runtimePromise` for starting effects from callbacks such as event handlers.

## Sharing resources

- **Cache**, **ScopedCache**: results by key, with capacity and TTL; concurrent lookups for the same key share one computation. ScopedCache entries own resources that are released on eviction.
- **RcRef**, **RcMap**: a resource acquired on first use and released when the last user lets go, optionally after an idle time. RcMap does this per key.
- **Pool**: a set of reusable resources such as connections. `make`, `makeWithTTL`, `get`, `invalidate`.
- **Resource**, **ScopedRef**: a value refreshed on a schedule or by hand; a resource-backed value that can be swapped, releasing the old one.
- **LayerMap**: a separate layer built per key, e.g. services per tenant, built on demand and released when idle.
- **Request**, **RequestResolver**: individual lookups batched and deduped into bulk calls. `Effect.request`.

## Scheduling and fallbacks

- **Schedule**: retry and repeat policies. `exponential`, `spaced`, `fixed`, `cron`, `jittered`, `recurs`, `upTo`, `during`.
- **Cron**: `parse`, `next` and `prev` occurrences, `match` for a date.
- **ExecutionPlan**: ordered fallbacks, each step with its own attempts and schedule.

## Durable work

- **Workflow** (`effect/workflow`): long-running processes that survive restarts, made of `Activity` steps with retries and idempotency keys, durable sleeps (`DurableClock`), signals from outside (`DurableDeferred`) and compensation on failure (`withCompensation`).
- **DurableQueue** (`effect/workflow`): a workflow hands an item to persisted background workers and suspends until a worker records the result.
- **PersistedQueue** (`effect/persistence`): a durable work queue with dead letters, without the workflow machinery.
- **Entity**, **Singleton**, **ClusterCron** (`effect/cluster`): stateful entities addressed by id and spread across machines, processes that run once per cluster, and cron jobs that fire once per cluster.
- **EventLog** (`effect/eventlog`): an event-sourced log with handlers, compaction and optionally encrypted sync to a server.

## Structures

- **Graph**: nodes and edges with `topo` ordering, `findCycle`, `dijkstra`, `bfs`, `dfs`, `connectedComponents`, and `toMermaid` for diagrams. Dependency ordering is the common case.
- **HashRing**: consistent hashing of keys onto nodes, for sharding.
- **Worker** (`effect/workers`): runs effects in worker threads, typically through `RpcClient.layerProtocolWorker`.
