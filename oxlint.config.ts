import { effectNative, strict as effect } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import landmines from "ultracite/oxlint/landmines";
import vitest from "ultracite/oxlint/vitest";

const effectNativeAt = (severity: "error" | "off") =>
  Object.fromEntries(
    Object.keys(effectNative.rules ?? {}).map((rule) => [rule, severity])
  );

export default defineConfig({
  extends: [
    core,
    vitest,
    landmines,
    antiSlop,
    effect,
    { ...effectNative, rules: effectNativeAt("error") },
  ],
  // Vendored by the skills CLI.
  ignorePatterns: [
    ...core.ignorePatterns,
    ".agents/skills/**",
    ".claude/skills/**",
  ],
  options: {
    reportUnusedDisableDirectives: "error",
    typeAware: true,
    typeCheck: true,
  },
  // An override matches a kind of file by pattern, never a named source file.
  // An exception for one file is an inline disable with its reason, which
  // `reportUnusedDisableDirectives` fails once it is stale; an override whose
  // pattern matches nothing passes silently. Which package may import which is
  // set by each package.json's dependencies and `exports`, which Bun's isolated
  // install enforces, so it needs no `no-restricted-imports`.
  overrides: [
    {
      // They run outside any Effect program.
      files: ["*.config.ts", "vitest.setup.ts"],
      rules: effectNativeAt("off"),
    },
    {
      // What runs in the browser never reaches server code. `web` lists the
      // server packages as dev dependencies for its tests' fixtures alone.
      files: ["apps/web/src/**/*.ts"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: [
                  "@module-viewer/*/*Handlers",
                  "@module-viewer/analysis-pipeline",
                  "@module-viewer/analysis-pipeline/*",
                  "@module-viewer/data-store",
                  "@module-viewer/data-store/*",
                  "@module-viewer/project-catalog",
                  "@module-viewer/project-catalog/*",
                ],
                message: "Server code, which the browser must not import.",
              },
            ],
          },
        ],
      },
    },
    {
      files: ["apps/web/src/**/*.test.ts", "apps/web/src/**/*.fixture.ts"],
      rules: { "eslint/no-restricted-imports": "off" },
    },
    {
      // `expect` inside `it.effect(() => Effect.gen(...))` is in a test.
      // Ultracite's Vitest preset sets this rule in its own test-file
      // override, so this one takes effect only with the plugin enabled here.
      files: ["**/*.test.ts"],
      plugins: ["vitest"],
      rules: {
        // Its fix turns a title that names an imported namespace into the
        // namespace itself, which Vitest rejects.
        "vitest/prefer-describe-function-title": "off",
        "vitest/no-standalone-expect": [
          "error",
          {
            additionalTestBlockFunctions: [
              "it.effect",
              "it.live",
              "it.scoped",
              "it.scopedLive",
              "it.effect.each",
              "it.effect.prop",
            ],
          },
        ],
      },
    },
  ],
  rules: {
    // A reason, a measurement or a quirk is a comment beside the code.
    "landmines-style/no-comments": "off",

    // ── Effect ──────────────────────────────────────────────────────────
    // Ultracite's presets are written for general TypeScript, and these
    // rules fire on idiomatic Effect code.

    // Unstable or experimental marks an API that may change between minor
    // releases, not its quality: `effect/cli`, `@effect/platform-*` and
    // `@effect/vitest` are all marked.
    "effecttsgo/experimental-api-usage": "off",
    "effecttsgo/unstable-api-usage": "off",

    // Generators. `Effect.gen(function* () {})` and `Effect.fn("span")(...)`
    // take anonymous generators; `Effect.fn` names the span.
    "eslint/func-names": ["error", "always", { generators: "never" }],
    // A body that only returns a value has no `yield`.
    "eslint/require-yield": "off",
    // `Effect.fn.Return<A, E, R>` annotates what an `Effect.fn` returns.
    "landmines-types/no-explicit-return-types": "off",
    // `return yield* new SomeError()` on one branch, `return value` on another.
    "typescript/consistent-return": "off",

    // Declarations.
    // A service class sits beside the `Schema.TaggedError` classes it fails with.
    "eslint/max-classes-per-file": "off",
    // `const User = Schema.Struct(...)` and `type User = typeof User.Type`.
    "eslint/no-redeclare": "off",
    // Error and schema classes are declared below the generators that
    // `yield*` them, which run later.
    "eslint/no-use-before-define": [
      "error",
      { classes: false, functions: false, variables: false },
    ],
    // Effect writes `Array<A>` and `ReadonlyArray<A>`.
    "typescript/array-type": [
      "error",
      { default: "generic", readonly: "generic" },
    ],
    // Service shapes use method signatures: `{ query(sql: string): Effect<...> }`.
    "typescript/method-signature-style": "off",
    // `interface User extends Schema.Struct.Type<typeof User.fields> {}`.
    "typescript/no-empty-interface": ["error", { allowSingleExtends: true }],
    "typescript/no-empty-object-type": [
      "error",
      { allowInterfaces: "with-single-extends" },
    ],
    // `Effect<void>`.
    "typescript/no-invalid-void-type": "off",
    // A module named for its noun is PascalCase, as Effect's own are.
    "unicorn/filename-case": [
      "error",
      { cases: { kebabCase: true, pascalCase: true } },
    ],
    // `Schema.TaggedError<Self>()("Tag", {...})` looks like an error built
    // without `new`.
    "unicorn/throw-new-error": "off",

    // Pipelines.
    // Nested callbacks reuse names, and `layer(...)((it) => ...)` shadows `it`.
    "eslint/no-shadow": "off",
    // `Effect.catch((error) => ...)` looks like a Node-style callback.
    "promise/prefer-await-to-callbacks": "off",
    // `Effect.promise(() => fetch(url))` returns a promise without `async`.
    "typescript/promise-function-async": "off",
    // Services are records of closures, so `const { get } = yield* Users` is safe.
    "typescript/unbound-method": "off",

    // Data-last `Array.forEach`, `Array.join` and similar look like the
    // native array methods these rules target.
    "unicorn/no-array-for-each": "off",
    "unicorn/no-array-method-this-argument": "off",
    "unicorn/require-array-join-separator": "off",
  },
});
