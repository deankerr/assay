import type * as AgentDocs from "@module-viewer/results/AgentDocs";
import { Array, Option, Order, Result, Schema, String, pipe } from "effect";
import { Yaml } from "effect/encoding";

import * as References from "./AgentDocsAnalysis/References.ts";
import * as ProjectPath from "./ProjectPath.ts";

// A tree of files as far as it was read: the text files with their content,
// the files known only by their size, and the symbolic links. A project's is
// its snapshot and what its documents name outside it; a package's is what
// it holds for agents.
export interface Tree {
  readonly files: ReadonlyArray<{
    readonly content: string;
    readonly path: string;
  }>;
  readonly links: ReadonlyArray<{
    readonly path: string;
    readonly target: string;
  }>;
  readonly sized: ReadonlyArray<{
    readonly bytes: number;
    readonly path: string;
  }>;
}

// Where a tree keeps its skills. A project keeps them in `.agents/skills` or
// `.claude/skills`, at any depth. A package may also ship them in `skills/`.
export type Layout = "package" | "project";

const memoryNames: ReadonlySet<string> = new Set([
  "AGENTS.md",
  "AGENTS.override.md",
  "CLAUDE.local.md",
  "CLAUDE.md",
]);

const llmsNames: ReadonlySet<string> = new Set(["llms-full.txt", "llms.txt"]);

const skillFile = "SKILL.md";

const encoder = new TextEncoder();

const bytesOf = (content: string): number => encoder.encode(content).length;

const nameOf = (path: string): string =>
  Option.match(String.lastIndexOf(path, "/"), {
    onNone: () => path,
    onSome: (index) => String.slice(path, index + 1),
  });

const isUnder = (directory: string) => (path: string) =>
  String.startsWith(`${directory}/`)(path);

const isInstalled = (path: string): boolean =>
  path === "node_modules" ||
  String.startsWith("node_modules/")(path) ||
  String.includes("/node_modules/")(path);

const isSkillRoot =
  (layout: Layout) =>
  (directory: string): boolean =>
    directory === ".agents/skills" ||
    directory === ".claude/skills" ||
    String.endsWith("/.agents/skills")(directory) ||
    String.endsWith("/.claude/skills")(directory) ||
    (layout === "package" && directory === "skills");

const byPath = Order.mapInput(
  Order.String,
  ({ path }: { readonly path: string }) => path
);

// The paths a written reference may mean: from the document's own directory,
// and from the root, which is how instructions are often written.
const meanings = (from: string, written: string): ReadonlyArray<string> =>
  Array.dedupe(
    Array.getSomes([
      ProjectPath.resolve(ProjectPath.directoryOf(from), written),
      ProjectPath.resolve("", written),
    ])
  );

const index = (tree: Tree) => {
  const content = new Map(
    Array.map(tree.files, (file) => [file.path, file.content])
  );

  const bytes = new Map<string, number>([
    ...Array.map(tree.sized, (file) => [file.path, file.bytes] as const),
    ...Array.map(
      tree.files,
      (file) => [file.path, bytesOf(file.content)] as const
    ),
  ]);

  // Every directory with a file under it, and their bytes and count.
  const directories = new Map<string, { bytes: number; files: number }>();

  for (const [path, size] of bytes) {
    let directory = ProjectPath.directoryOf(path);

    while (directory !== "") {
      const sum = directories.get(directory) ?? { bytes: 0, files: 0 };
      directories.set(directory, {
        bytes: sum.bytes + size,
        files: sum.files + 1,
      });

      directory = ProjectPath.directoryOf(directory);
    }
  }

  const target = (
    path: string
  ): Option.Option<typeof AgentDocs.Target.Type> => {
    const file = bytes.get(path);

    if (file !== undefined) {
      return Option.some({ bytes: file, directory: false, files: 1, path });
    }

    return Option.map(Option.fromUndefinedOr(directories.get(path)), (sum) => ({
      ...sum,
      directory: true,
      path,
    }));
  };

  return { bytes, content, target };
};

type Index = ReturnType<typeof index>;

const hasExtension = /\.[A-Za-z0-9]+$/u;

const referencesOf =
  (tree: Index) =>
  (
    from: string,
    content: string
  ): ReadonlyArray<typeof AgentDocs.Reference.Type> =>
    Array.filterMap(References.of(content), ({ kind, written }) => {
      const target = pipe(
        meanings(from, written),
        Array.map(tree.target),
        Array.getSomes,
        // An import loads a file and nothing else.
        Array.filter((found) => kind === "mention" || !found.directory),
        Array.head
      );

      // A mention that leads nowhere is most likely not a path at all.
      const kept =
        Option.isSome(target) ||
        (kind === "import" && hasExtension.test(written));

      return kept ? Result.succeed({ kind, target, written }) : Result.failVoid;
    });

const Frontmatter = Schema.Struct({
  description: Schema.OptionFromOptionalKey(Schema.String),
  name: Schema.OptionFromOptionalKey(Schema.String),
});

const decodeFrontmatter = Schema.decodeUnknownOption(Frontmatter);

const frontmatterBlock = /^---\r?\n(?<yaml>[\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u;

const noFrontmatter = {
  description: Option.none<string>(),
  name: Option.none<string>(),
};

const frontmatterOf = (content: string) =>
  Option.match(Option.fromNullishOr(frontmatterBlock.exec(content)), {
    onNone: () => ({ ...noFrontmatter, bytes: 0 }),
    onSome: (match) => ({
      bytes: bytesOf(match[0]),
      ...Option.getOrElse(
        pipe(
          Result.getSuccess(Yaml.parse(match.groups?.yaml ?? "")),
          Option.flatMap(decodeFrontmatter)
        ),
        () => noFrontmatter
      ),
    }),
  });

const skillsOf = (
  tree: Index,
  layout: Layout,
  references: ReturnType<typeof referencesOf>
): ReadonlyArray<typeof AgentDocs.Skill.Type> =>
  pipe(
    Array.fromIterable(tree.content),
    Array.filter(
      ([path]) =>
        nameOf(path) === skillFile &&
        !isInstalled(path) &&
        isSkillRoot(layout)(
          ProjectPath.directoryOf(ProjectPath.directoryOf(path))
        )
    ),
    Array.map(([path, content]) => {
      const directory = ProjectPath.directoryOf(path);
      const frontmatter = frontmatterOf(content);

      return {
        description: frontmatter.description,
        directory,
        files: Array.sort(
          Array.map(
            Array.filter(Array.fromIterable(tree.bytes), ([file]) =>
              isUnder(directory)(file)
            ),
            ([file, bytes]) => ({ bytes, path: file })
          ),
          byPath
        ),
        frontmatterBytes: frontmatter.bytes,
        name: Option.getOrElse(frontmatter.name, () => nameOf(directory)),
        references: references(path, content),
      };
    }),
    Array.sortWith(({ directory }) => directory, Order.String)
  );

const documentOf =
  (tree: Index, references: ReturnType<typeof referencesOf>) =>
  (path: string): Option.Option<typeof AgentDocs.Document.Type> =>
    Option.map(Option.fromUndefinedOr(tree.content.get(path)), (content) => ({
      bytes: bytesOf(content),
      path,
      references: references(path, content),
    }));

// The documents imported from these, and from those, at any depth, that are
// not among them.
const importedFrom = (
  documents: ReadonlyArray<typeof AgentDocs.Document.Type>,
  document: (path: string) => Option.Option<typeof AgentDocs.Document.Type>
): ReadonlyArray<typeof AgentDocs.Document.Type> => {
  const seen = new Set(Array.map(documents, ({ path }) => path));
  const found: Array<typeof AgentDocs.Document.Type> = [];
  let next = documents;

  while (Array.isReadonlyArrayNonEmpty(next)) {
    const imported = pipe(
      next,
      Array.flatMap(({ references }) => references),
      Array.filter(({ kind }) => kind === "import"),
      Array.flatMap(({ target }) => Option.toArray(target)),
      Array.map(({ path }) => path),
      Array.filter((path) => !seen.has(path)),
      Array.dedupe,
      Array.map(document),
      Array.getSomes
    );

    for (const { path } of imported) {
      seen.add(path);
    }

    found.push(...imported);
    next = imported;
  }

  return Array.sort(found, byPath);
};

const isMemory = (layout: Layout) => (path: string) =>
  memoryNames.has(nameOf(path)) && !isInstalled(path) && !inSkill(layout, path);

// A file of a skill is the skill's, whatever its name.
const inSkill = (layout: Layout, path: string): boolean => {
  let directory = ProjectPath.directoryOf(path);

  while (directory !== "") {
    if (isSkillRoot(layout)(ProjectPath.directoryOf(directory))) {
      return true;
    }

    directory = ProjectPath.directoryOf(directory);
  }

  return false;
};

const isLinkOfInterest = (layout: Layout) => (path: string) =>
  memoryNames.has(nameOf(path)) ||
  isSkillRoot(layout)(path) ||
  isSkillRoot(layout)(ProjectPath.directoryOf(path)) ||
  nameOf(path) === ".agents" ||
  nameOf(path) === ".claude";

export const run = (
  tree: Tree,
  layout: Layout
): typeof AgentDocs.AgentDocs.Type => {
  const indexed = index(tree);
  const references = referencesOf(indexed);
  const document = documentOf(indexed, references);

  const documentsNamed = (named: (path: string) => boolean) =>
    Array.getSomes(
      Array.map(
        Array.sort(
          Array.filter(Array.fromIterable(indexed.content.keys()), named),
          Order.String
        ),
        document
      )
    );

  const memory = documentsNamed(isMemory(layout));

  return {
    imported: importedFrom(memory, document),
    links: Array.sort(
      Array.map(
        Array.filter(tree.links, ({ path }) => isLinkOfInterest(layout)(path)),
        ({ path, target }) => ({
          path,
          resolved: String.startsWith("/")(target)
            ? Option.none()
            : ProjectPath.resolve(ProjectPath.directoryOf(path), target),
          target,
        })
      ),
      byPath
    ),
    llms: documentsNamed(
      (path) =>
        llmsNames.has(nameOf(path)) &&
        !isInstalled(path) &&
        !inSkill(layout, path)
    ),
    memory,
    skills: skillsOf(indexed, layout, references),
  };
};

// What the documents of a tree name that the tree does not hold yet: the
// files to read, since what they import is loaded with them, and the paths to
// size, since what they mention is only pointed at. The caller reads them and
// asks again, until there is nothing more.
export interface Wanted {
  readonly read: ReadonlyArray<string>;
  readonly size: ReadonlyArray<string>;
}

export const wanted = (tree: Tree, layout: Layout): Wanted => {
  const indexed = index(tree);
  const docs = run(tree, layout);

  const named = pipe(
    [...docs.memory, ...docs.imported, ...docs.llms],
    Array.flatMap(({ path }) =>
      Array.map(
        References.of(indexed.content.get(path) ?? ""),
        (reference) => ({ ...reference, from: path })
      )
    ),
    Array.appendAll(
      Array.flatMap(docs.skills, ({ directory }) => {
        const path = `${directory}/${skillFile}`;

        return Array.map(
          References.of(indexed.content.get(path) ?? ""),
          (reference) => ({ ...reference, from: path })
        );
      })
    )
  );

  const unknown = (kind: References.Written["kind"]) =>
    Array.sort(
      pipe(
        named,
        Array.filter((reference) => reference.kind === kind),
        Array.flatMap(({ from, written }) => meanings(from, written)),
        Array.filter((path) => Option.isNone(indexed.target(path))),
        Array.dedupe
      ),
      Order.String
    );

  return { read: unknown("import"), size: unknown("mention") };
};
