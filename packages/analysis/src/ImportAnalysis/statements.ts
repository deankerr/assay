import { Array, Option, Order, Record, String } from "effect";
import { parseSync } from "oxc-parser";
import type { ExportImportName, ImportName } from "oxc-parser";

// One import or re-export statement as written, before its specifier is
// resolved.
export interface Statement {
  readonly names: ReadonlyArray<string>;
  readonly specifier: string;
  readonly start: number;
  readonly typeOnly: boolean;
}

// How a binding that is not imported by its own name is written in `names`.
const written: Record<string, string> = {
  All: "*",
  AllButDefault: "*",
  Default: "default",
  NamespaceObject: "*",
};

const nameOf = ({ kind, name }: ImportName | ExportImportName) =>
  Option.orElse(Record.get(written, kind), () => Option.fromNullishOr(name));

// A string literal with no escapes, which is its value between the quotes.
const stringLiteral = /^(?:"[^"\\]*"|'[^'\\]*')$/u;

// In source order. A file that does not parse has none.
export const read = (
  path: string,
  content: string
): ReadonlyArray<Statement> => {
  const { errors, module } = parseSync(path, content);

  if (Array.isArrayNonEmpty(errors)) {
    return [];
  }

  const imports = Array.map(
    module.staticImports,
    ({ entries, moduleRequest, start }) => ({
      names: Array.getSomes(
        Array.map(entries, ({ importName }) => nameOf(importName))
      ),
      specifier: moduleRequest.value,
      start,
      typeOnly:
        Array.isArrayNonEmpty(entries) &&
        Array.every(entries, ({ isType }) => isType),
    })
  );

  const reExports = Array.getSomes(
    Array.map(module.staticExports, ({ entries, start }) =>
      Option.map(
        Array.findFirst(entries, ({ moduleRequest }) =>
          Option.fromNullishOr(moduleRequest)
        ),
        ({ value }) => ({
          names: Array.getSomes(
            Array.map(entries, ({ importName }) => nameOf(importName))
          ),
          specifier: value,
          start,
          typeOnly: Array.every(entries, ({ isType }) => isType),
        })
      )
    )
  );

  const dynamicImports = Array.getSomes(
    Array.map(module.dynamicImports, ({ moduleRequest, start }) =>
      Option.map(
        Option.liftPredicate(
          String.slice(content, moduleRequest.start, moduleRequest.end),
          (argument) => stringLiteral.test(argument)
        ),
        (literal) => ({
          names: [],
          specifier: String.slice(literal, 1, -1),
          start,
          typeOnly: false,
        })
      )
    )
  );

  return Array.sortWith(
    [...imports, ...reExports, ...dynamicImports],
    ({ start }) => start,
    Order.Number
  );
};
