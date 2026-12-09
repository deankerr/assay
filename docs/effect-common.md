# Effect modules

Commonly useful modules from the `effect` package. All but the last section are synchronous and work in any code without the Effect runtime. Each module is one file, `node_modules/.bun/node_modules/effect/src/<Module>.ts`. Modules from a subpath such as `effect/encoding` are imported from it, e.g. `import { Base64 } from "effect/encoding"`, and live in that folder of `src/`.

## Lists and collections

- **Array**: grouping, splitting and reshaping arrays. `groupBy`, `partition`, `dedupe`, `chunksOf`, `window`, `sortBy`, `findFirst` returning an Option, `NonEmptyArray`.
- **Iterable**: the same operations, lazy, over generators and large sources. `map`, `filter`, `chunksOf`, `unfold`.
- **HashMap**, **HashSet**: immutable maps and sets whose keys compare by value, not by reference.
- **Trie**: lookup by string prefix. `keysWithPrefix`, `longestPrefixOf`.
- **MutableHashMap**, **MutableHashSet**, **MutableList**, **MutableRef**: in-place versions with value-equality keys.

## Objects

- **Struct**: reshaping plain objects. `pick`, `omit`, `evolve`, `renameKeys`, `makeReducer` for merging field by field.
- **Record**: string-keyed dictionaries. `map`, `filter`, `mapKeys`, `get` returning an Option, `fromIterableBy`, `makeReducerUnion` for merging dictionaries.
- **Tuple**: fixed-length arrays. `make`, `evolve`.
- **Optic**: lenses for updates deep inside immutable data.

## Missing values and failures

- **Option**: a value that may be absent. `fromNullishOr`, `getOrElse`, `match`.
- **Result**: success or failure as a value, without throwing. `try`, `liftPredicate`, `match`.
- **UndefinedOr**: Option-style helpers that keep a plain `A | undefined`.

## Narrowing and branching

- **Match**: exhaustive matching on unions and tagged objects. `Match.type`, `tag`, `exhaustive`.
- **Predicate**: composable type guards. `isTagged`, `hasProperty`, `isNotNullish`, `and`, `or`.

## Comparing and sorting

- **Order**: comparators. `mapInput` sorts by a field, `combine` breaks ties, plus `min`, `max`, `clamp`.
- **Equivalence**: custom equality, e.g. `mapInput` to compare by a field.
- **Equal**, **Hash**: structural equality, which Data classes, HashMap and HashSet use.

## Domain values

- **Data**: classes with structural equality. `Class`, `TaggedClass`, `TaggedError`, `taggedEnum`.
- **Brand**: distinct types over primitives, such as `UserId` over string. `nominal`, `check`.
- **Redacted**: secrets that print as `<redacted>` in logs and JSON. `make`, `value`.

## Text and numbers

- **String**: case conversion and multi-line text. `camelCase`, `kebabCase`, `stripMargin`.
- **Number**: `parse` returning an Option, `clamp`, rounding to a precision.
- **BigDecimal**: exact decimal arithmetic, for money. `fromString`, `round`.
- **RegExp**: `escape` for literal text in a pattern.
- **Rational**: exact fractions, where `1/3` stays `1/3`.
- **ByteSize**: byte counts with units. `fromString("10 MiB")`, `megabytes(5)`, `format`.

## Time

- **Duration**: lengths of time. `minutes(5)`, `fromInput("5 minutes")`, `toMillis`.
- **DateTime**: instants and time zones. `add({ days: 1 })`, `makeZoned`, `formatIso`.
- **Cron**: cron expressions. `parse`, `next` occurrence.

## Ids and encodings

- **SecureRandom** (`effect/crypto`): `uuidV4Unsafe`, `uuidV7Unsafe` and `ulidUnsafe` generate ids synchronously.
- **Base64**, **Base64Url**, **Hex** (`effect/encoding`): `encode`, and `decode` returning a Result.

## Functions, JSON and display

- **Function**: `pipe`, `flow`, and `dual` for functions that take their data first or last.
- **JsonPatch**: `get(a, b)` produces an RFC 6902 patch, `apply` applies it.
- **JsonPointer**: escaping path tokens.
- **Formatter**: `format` for any value, safe with circular references and Redacted.

## In Effect programs

- **Random**: randomness that tests can seed. `nextInt`, `nextIntBetween`, `choice`, `shuffle`.
- **Clock**: the current time as a service, so tests can control it.
- **TestClock** (`effect/testing`): time that moves only when the test says so. `adjust`, `setTime`. Tests of timeouts, schedules and retries run instantly.
- **TestConsole** (`effect/testing`): captured console output. `logLines`, `errorLines`.
- **Digest** (`effect/crypto`): `sha256`, `sha512` and `md5` hashes, through the Digest service.
