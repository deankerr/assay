# ImportGraphAnalysis

Every import and re-export statement of every source file, with the file or package it reaches. It reads the source with oxc's parser and knows nothing of what TypeScript would infer.

## Whether an import loads its target

`form` records how a statement is written, because only that is certain from the source:

- `type`: `import type` and `export type ... from`. The compiler always removes these.
- `static`: every other `import` and `export ... from`, including `import { type A }`. Under `verbatimModuleSyntax` it loads its target, even when every name in it is a type: the compiler leaves `import {} from "./a"` behind.
- `dynamic`: `import()` with a string literal. It loads its target when the call runs, not before the file does. A computed specifier is not recorded.

Without `verbatimModuleSyntax`, the compiler may also remove a `static` import whose names are only used as types. So a cycle of `static` imports can be one that does not exist at runtime, but no cycle that does is missed. Telling the two apart would need the project's compiler settings.

`typeOnly` is a different fact: no value is imported. `import { type A }` is `typeOnly` and `static`.

## Names a namespace is read by

A project whose imports are namespaces (`import * as Order`) says nothing in its import statements about which names it uses. `members` lists the names read from such a binding anywhere in the file (`total` in `Order.total`, as a value, a type or a JSX element), so that a view can count uses of each export. A binding of the same name in an inner scope is taken for the import.

## Resolution

A specifier is resolved in this order, the way TypeScript would for these cases:

1. A relative path, trying the extensions and index files TypeScript tries.
2. A name the importing file's package gives a path: its package.json `imports` (`#lib/*`) and the `paths` of the tsconfig.json beside it (`@/*`). What a tsconfig inherits with `extends` is not followed.
3. A package of the project, through its `exports`.
4. Anything else is an `External` package, by name.

What none of these reaches is `Unresolved`, and is recorded, not an error. `oxc-resolver` can take over if a project needs more than this.
