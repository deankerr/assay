import {
  Array,
  MutableHashMap,
  Option,
  Order,
  Predicate,
  Record,
  Result,
  String,
} from "effect";
import { Visitor, parseSync } from "oxc-parser";
import type {
  ExportImportName,
  ImportName,
  Program,
  StaticImport,
} from "oxc-parser";

// One import or re-export statement as written, before its specifier is
// resolved.
export interface Statement {
  readonly form: "dynamic" | "static" | "type";
  readonly members: ReadonlyArray<string>;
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

// The bindings of a statement that stand for a whole module.
const namespacesOf = ({ entries }: Pick<StaticImport, "entries">) =>
  Array.flatMap(entries, ({ importName, localName }) =>
    nameOf(importName).pipe(
      Option.filter((name) => name === "*"),
      Option.match({ onNone: () => [], onSome: () => [localName.value] })
    )
  );

// The names read from each of the given bindings anywhere in the file: as a
// value (`Order.total`, `Order["total"]`), as a type (`Order.Order`) and as
// an element (`<Order.Row />`). A binding of the same name declared in an
// inner scope is taken for the same one.
const membersRead = (program: Program, bindings: ReadonlySet<string>) => {
  const read = MutableHashMap.empty<string, ReadonlyArray<string>>();

  const add = (binding: string, member: string) => {
    if (bindings.has(binding)) {
      MutableHashMap.modifyAt(read, binding, (members) =>
        Option.some([...Option.getOrElse(members, () => []), member])
      );
    }
  };

  new Visitor({
    JSXMemberExpression: ({ object, property }) => {
      if (object.type === "JSXIdentifier") {
        add(object.name, property.name);
      }
    },
    MemberExpression: ({ computed, object, property }) => {
      if (object.type !== "Identifier") {
        return;
      }

      if (!computed && property.type === "Identifier") {
        add(object.name, property.name);
      }

      if (
        computed &&
        property.type === "Literal" &&
        Predicate.isString(property.value)
      ) {
        add(object.name, property.value);
      }
    },
    TSQualifiedName: ({ left, right }) => {
      if (left.type === "Identifier") {
        add(left.name, right.name);
      }
    },
  }).visit(program);

  return (binding: string): ReadonlyArray<string> =>
    Option.getOrElse(MutableHashMap.get(read, binding), () => []);
};

// Where each `import type` and `export type ... from` statement starts, which
// is where the module record says its import or export starts.
const typeStatements = (program: Program): ReadonlySet<number> =>
  new Set(
    Array.filterMap(program.body, (node) =>
      (node.type === "ImportDeclaration" && node.importKind === "type") ||
      ((node.type === "ExportNamedDeclaration" ||
        node.type === "ExportAllDeclaration") &&
        node.exportKind === "type")
        ? Result.succeed(node.start)
        : Result.failVoid
    )
  );

// A string literal with no escapes, which is its value between the quotes.
const stringLiteral = /^(?:"[^"\\]*"|'[^'\\]*')$/u;

// In source order. A file that does not parse has none.
export const read = (
  path: string,
  content: string
): ReadonlyArray<Statement> => {
  const { errors, module, program } = parseSync(path, content);

  if (Array.isArrayNonEmpty(errors)) {
    return [];
  }

  const typed = typeStatements(program);

  const formAt = (start: number) =>
    typed.has(start) ? ("type" as const) : ("static" as const);

  const readFrom = membersRead(
    program,
    new Set(Array.flatMap(module.staticImports, namespacesOf))
  );

  const imports = Array.map(
    module.staticImports,
    ({ entries, moduleRequest, start }) => ({
      form: formAt(start),
      members: Array.sort(
        Array.dedupe(Array.flatMap(namespacesOf({ entries }), readFrom)),
        Order.String
      ),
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
          form: formAt(start),
          members: [],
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
          form: "dynamic" as const,
          members: [],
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
