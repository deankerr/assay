import type * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import { Array, Option, Predicate, Record, String, pipe } from "effect";
import { parseSync } from "oxc-parser";
import type {
  BindingPattern,
  BindingRestElement,
  Declaration,
  ExportDefaultDeclarationKind,
  Expression,
  Statement,
  VariableDeclaration,
} from "oxc-parser";

type Found = typeof ModuleSymbols.Symbol.Type;

type Origin = typeof ModuleSymbols.Origin.Type;

// A declared name before its place in the file is known.
type Declared = Pick<Found, "kind" | "name" | "origin">;

// An expression that is only names, such as `a` or `a.b.c`, as written.
const nameOf = (expression: Expression): Option.Option<string> => {
  if (expression.type === "Identifier") {
    return Option.some(expression.name);
  }

  if (
    expression.type === "MemberExpression" &&
    !expression.computed &&
    expression.property.type === "Identifier"
  ) {
    const { name } = expression.property;

    return Option.map(
      nameOf(expression.object),
      (object) => `${object}.${name}`
    );
  }

  return Option.none();
};

// What is left without the wrappers that do not change what an expression
// is: parentheses, `await`, and what only tells the type checker something.
const unwrapped = (expression: Expression): Expression => {
  if (
    expression.type === "ParenthesizedExpression" ||
    expression.type === "TSAsExpression" ||
    expression.type === "TSSatisfiesExpression" ||
    expression.type === "TSNonNullExpression" ||
    expression.type === "TSTypeAssertion" ||
    expression.type === "TSInstantiationExpression"
  ) {
    return unwrapped(expression.expression);
  }

  return expression.type === "AwaitExpression"
    ? unwrapped(expression.argument)
    : expression;
};

// The first thing called in a chain of calls and of members of calls: `make`
// in `make(a).with(b).done()`. A callee that is only names is itself.
const chainHead = (expression: Expression): Option.Option<string> => {
  const inner = unwrapped(expression);

  if (inner.type === "CallExpression" || inner.type === "NewExpression") {
    return Option.orElse(nameOf(inner.callee), () => chainHead(inner.callee));
  }

  return inner.type === "MemberExpression"
    ? chainHead(inner.object)
    : Option.none();
};

const called = (head: Option.Option<string>): Origin =>
  Option.match(head, {
    onNone: () => ({ _tag: "Other" }),
    onSome: (callee) => ({ _tag: "Call", callee }),
  });

const literalType = (
  literal: Extract<Expression, { readonly type: "Literal" }>
): Extract<Origin, { readonly _tag: "Literal" }>["type"] => {
  if ("regex" in literal) {
    return "regexp";
  }

  if ("bigint" in literal) {
    return "bigint";
  }

  if (Predicate.isString(literal.value)) {
    return "string";
  }

  if (Predicate.isNumber(literal.value)) {
    return "number";
  }

  return Predicate.isBoolean(literal.value) ? "boolean" : "null";
};

const originOf = (expression: Expression): Origin => {
  const inner = unwrapped(expression);

  if (inner.type === "CallExpression" || inner.type === "NewExpression") {
    return called(chainHead(inner));
  }

  if (inner.type === "TaggedTemplateExpression") {
    return called(Option.orElse(nameOf(inner.tag), () => chainHead(inner.tag)));
  }

  if (
    inner.type === "ArrowFunctionExpression" ||
    inner.type === "FunctionExpression"
  ) {
    return { _tag: "Function" };
  }

  if (inner.type === "TemplateLiteral") {
    return { _tag: "Literal", type: "string" };
  }

  if (inner.type === "Literal") {
    return { _tag: "Literal", type: literalType(inner) };
  }

  // A number is still written out under its sign.
  if (
    inner.type === "UnaryExpression" &&
    (inner.operator === "-" || inner.operator === "+")
  ) {
    const signed = originOf(inner.argument);

    return signed._tag === "Literal" &&
      (signed.type === "number" || signed.type === "bigint")
      ? signed
      : { _tag: "Other" };
  }

  if (inner.type === "ObjectExpression") {
    return { _tag: "Object" };
  }

  return Option.match(nameOf(inner), {
    onNone: () => ({ _tag: "Other" }),
    onSome: (name) => ({ _tag: "Reference", name }),
  });
};

// Every name a pattern binds, in the order they are written.
const namesIn = (
  pattern: BindingPattern | BindingRestElement
): ReadonlyArray<string> => {
  if (pattern.type === "Identifier") {
    return [pattern.name];
  }

  if (pattern.type === "ObjectPattern") {
    return Array.flatMap(pattern.properties, (property) =>
      namesIn(property.type === "Property" ? property.value : property)
    );
  }

  if (pattern.type === "ArrayPattern") {
    return Array.flatMap(
      Array.getSomes(Array.map(pattern.elements, Option.fromNullishOr)),
      namesIn
    );
  }

  return namesIn(
    pattern.type === "RestElement" ? pattern.argument : pattern.left
  );
};

const variables = ({
  declarations,
  kind,
}: VariableDeclaration): ReadonlyArray<Declared> =>
  Array.flatMap(declarations, ({ id, init }) =>
    Array.map(namesIn(id), (name) => ({
      kind: kind === "await using" ? "using" : kind,
      name,
      origin:
        id.type === "Identifier"
          ? Option.map(Option.fromNullishOr(init), originOf)
          : Option.none(),
    }))
  );

// The names a declaration declares. One that has no name of its own, which
// only an `export default` allows, is named by `unnamed`.
const declaredBy = (
  content: string,
  declaration: Declaration | ExportDefaultDeclarationKind,
  unnamed: Option.Option<string> = Option.none()
): ReadonlyArray<Declared> => {
  const named = (
    id: { readonly name: string } | null,
    declared: Omit<Declared, "name">
  ) =>
    Array.fromOption(
      Option.map(
        Option.orElse(
          Option.map(Option.fromNullishOr(id), ({ name }) => name),
          () => unnamed
        ),
        (name) => ({ ...declared, name })
      )
    );

  if (declaration.type === "VariableDeclaration") {
    return variables(declaration);
  }

  if (
    declaration.type === "FunctionDeclaration" ||
    declaration.type === "TSDeclareFunction"
  ) {
    return named(declaration.id, { kind: "function", origin: Option.none() });
  }

  if (declaration.type === "ClassDeclaration") {
    return named(declaration.id, {
      kind: "class",
      origin: Option.map(
        Option.fromNullishOr(declaration.superClass),
        originOf
      ),
    });
  }

  if (declaration.type === "TSInterfaceDeclaration") {
    return named(declaration.id, { kind: "interface", origin: Option.none() });
  }

  if (declaration.type === "TSTypeAliasDeclaration") {
    return named(declaration.id, { kind: "type", origin: Option.none() });
  }

  if (declaration.type === "TSEnumDeclaration") {
    return named(declaration.id, { kind: "enum", origin: Option.none() });
  }

  if (declaration.type === "TSModuleDeclaration") {
    return [
      {
        kind: "namespace",
        // As written, so the quotes of `declare module "name"` stay.
        name: String.slice(declaration.id.start, declaration.id.end)(content),
        origin: Option.none(),
      },
    ];
  }

  return [];
};

// The names a statement exports a name it declares under.
const underItsOwn = (name: string): ReadonlyArray<string> => [name];
const asDefault = (): ReadonlyArray<string> => ["default"];
const underNone = (): ReadonlyArray<string> => [];

// The statement's own declarations and the names it exports each under.
const declarationsOf = (content: string, statement: Statement) => {
  if (statement.type === "ExportNamedDeclaration") {
    return {
      declared: Option.match(Option.fromNullishOr(statement.declaration), {
        onNone: () => [],
        onSome: (declaration) => declaredBy(content, declaration),
      }),
      exportedAs: underItsOwn,
    };
  }

  if (statement.type === "ExportDefaultDeclaration") {
    return {
      declared: declaredBy(
        content,
        statement.declaration,
        Option.some("default")
      ),
      exportedAs: asDefault,
    };
  }

  return {
    declared:
      statement.type === "VariableDeclaration" ||
      statement.type === "FunctionDeclaration" ||
      statement.type === "TSDeclareFunction" ||
      statement.type === "ClassDeclaration" ||
      statement.type === "TSInterfaceDeclaration" ||
      statement.type === "TSTypeAliasDeclaration" ||
      statement.type === "TSEnumDeclaration" ||
      statement.type === "TSModuleDeclaration"
        ? declaredBy(content, statement)
        : [],
    exportedAs: underNone,
  };
};

// A name declared elsewhere in the module with a name this statement exports
// it under: each of an `export { a, b as c }` that names no other module,
// and the one of an `export default a`.
const exportedLater = (
  statement: Statement
): ReadonlyArray<{ readonly as: string; readonly local: string }> => {
  if (
    statement.type === "ExportDefaultDeclaration" &&
    statement.declaration.type === "Identifier"
  ) {
    return [{ as: "default", local: statement.declaration.name }];
  }

  return statement.type === "ExportNamedDeclaration" &&
    statement.source === null &&
    statement.declaration === null
    ? Array.getSomes(
        Array.map(statement.specifiers, ({ exported, local }) =>
          local.type === "Identifier"
            ? Option.some({
                as:
                  exported.type === "Identifier"
                    ? exported.name
                    : exported.value,
                local: local.name,
              })
            : Option.none()
        )
      )
    : [];
};

// A signature of a function that the module also implements. The
// implementation is the declaration, so an overload is not one more.
const isOverload = (implemented: ReadonlySet<string>, statement: Statement) => {
  const declaration =
    statement.type === "ExportNamedDeclaration" ||
    statement.type === "ExportDefaultDeclaration"
      ? statement.declaration
      : statement;

  return (
    declaration?.type === "TSDeclareFunction" &&
    implemented.has(declaration.id?.name ?? "default")
  );
};

const implementedIn = (statements: ReadonlyArray<Statement>) =>
  new Set(
    Array.flatMap(statements, (statement) => {
      const declaration =
        statement.type === "ExportNamedDeclaration" ||
        statement.type === "ExportDefaultDeclaration"
          ? statement.declaration
          : statement;

      return declaration?.type === "FunctionDeclaration"
        ? [declaration.id?.name ?? "default"]
        : [];
    })
  );

// The line an offset into the content is on, counted from 1.
const lineAt = (content: string, offset: number): number =>
  String.split("\n")(String.slice(0, offset)(content)).length;

// The top-level declarations of one file, in the order they are written. A
// file that does not parse has none.
export const read = (path: string, content: string): ReadonlyArray<Found> => {
  const { errors, program } = parseSync(path, content);

  if (Array.isArrayNonEmpty(errors)) {
    return [];
  }

  const implemented = implementedIn(program.body);

  const later = Array.groupBy(
    Array.flatMap(program.body, exportedLater),
    ({ local }) => local
  );

  return pipe(
    Array.filter(
      program.body,
      (statement) => !isOverload(implemented, statement)
    ),
    Array.flatMap((statement) => {
      const { declared, exportedAs } = declarationsOf(content, statement);

      return Array.map(declared, (symbol) => ({
        ...symbol,
        endLine: lineAt(content, Math.max(statement.start, statement.end - 1)),
        exportedAs: Array.dedupe([
          ...exportedAs(symbol.name),
          ...Array.map(
            Option.getOrElse(Record.get(later, symbol.name), () => []),
            ({ as }) => as
          ),
        ]),
        line: lineAt(content, statement.start),
      }));
    })
  );
};
