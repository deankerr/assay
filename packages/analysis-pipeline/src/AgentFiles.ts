import type * as Project from "@module-viewer/domain/Project";
import {
  Array,
  ByteSize,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Schema,
  String,
  pipe,
} from "effect";

import * as AgentDocsAnalysis from "./AgentDocsAnalysis/AgentDocsAnalysis.ts";
import type * as SourceSnapshot from "./SourceSnapshot.ts";

// Reads what agent documents name beyond the snapshot, such as a guide in
// node_modules, and what installed packages hold for agents. Nothing here
// fails: a path that cannot be read is one that is not there.

type Tree = AgentDocsAnalysis.Tree;

// An installed package and what it holds for agents, by paths relative to its
// own directory.
interface Installed {
  readonly name: string;
  readonly tree: Tree;
  readonly version: string;
}

const maxSize = ByteSize.mebibytes(1);

// A directory is sized file by file, and one with more files than this is
// not something an agent is pointed at to read.
const maxFiles = 5000;

// What follows imports is bounded, as agents bound it.
const maxRounds = 6;

const memoryNames = ["AGENTS.md", "AGENTS.override.md", "CLAUDE.md"];
const llmsNames = ["llms.txt", "llms-full.txt"];
const skillRoots = ["skills", ".agents/skills", ".claude/skills"];
const skillFile = "SKILL.md";

const stores = [".bun", ".pnpm"];

const utf8 = new TextDecoder("utf-8", { fatal: true });

const decodeUtf8 = Option.liftThrowable((bytes: Uint8Array) =>
  utf8.decode(bytes)
);

const Manifest = Schema.fromJsonString(
  Schema.Struct({ name: Schema.String, version: Schema.String })
);

const decodeManifest = Schema.decodeUnknownOption(Manifest);

// `@effect+platform-bun@4.2.0+305158c5` holds `@effect/platform-bun`.
const nameInStore = (id: string): Option.Option<string> =>
  pipe(
    String.indexOf("@")(String.slice(id, 1)),
    Option.map((at) =>
      String.replaceAll(String.slice(id, 0, at + 1), "+", "/")
    ),
    Option.filter(String.isNonEmpty)
  );

const empty: Tree = { files: [], links: [], sized: [] };

const merge = (a: Tree, b: Tree): Tree => ({
  files: [...a.files, ...b.files],
  links: [...a.links, ...b.links],
  sized: [...a.sized, ...b.sized],
});

export const make = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;

  const info = (absolute: string) => Effect.option(fs.stat(absolute));

  const list = (absolute: string) =>
    Effect.orElseSucceed(fs.readDirectory(absolute), () => []);

  const isLink = (absolute: string) =>
    Effect.map(Effect.option(fs.readLink(absolute)), Option.isSome);

  // A file as text when it is small enough and is text, or else by its size.
  const file = Effect.fnUntraced(function* (root: string, path: string) {
    const absolute = paths.join(root, path);
    const stat = yield* info(absolute);

    if (Option.isNone(stat) || stat.value.type !== "File") {
      return empty;
    }

    const bytes = Number(stat.value.size);

    if (ByteSize.isGreaterThan(stat.value.size, maxSize)) {
      return { ...empty, sized: [{ bytes, path }] };
    }

    const content = Option.flatMap(
      yield* Effect.option(fs.readFile(absolute)),
      (read) => (read.includes(0) ? Option.none() : decodeUtf8(read))
    );

    return Option.match(content, {
      onNone: () => ({ ...empty, sized: [{ bytes, path }] }),
      onSome: (text) => ({ ...empty, files: [{ content: text, path }] }),
    });
  });

  // Every file under a directory, by its size.
  const directory = Effect.fnUntraced(function* (root: string, path: string) {
    const names = yield* Effect.orElseSucceed(
      fs.readDirectory(paths.join(root, path), { recursive: true }),
      () => []
    );

    if (names.length > maxFiles) {
      yield* Effect.logDebug("directory too large to size").pipe(
        Effect.annotateLogs({ files: names.length, path })
      );

      return empty;
    }

    const sized = yield* Effect.forEach(
      names,
      (name) =>
        Effect.map(info(paths.join(root, path, name)), (stat) =>
          Option.filter(stat, ({ type }) => type === "File").pipe(
            Option.map(({ size }) => ({
              bytes: Number(size),
              path: `${path}/${String.replaceAll(name, "\\", "/")}`,
            }))
          )
        ),
      { concurrency: 32 }
    );

    return {
      ...empty,
      sized: Array.sortWith(
        Array.getSomes(sized),
        ({ path }) => path,
        Order.String
      ),
    };
  });

  // A path whatever it is: a file, or a directory by the files under it.
  const anything = Effect.fnUntraced(function* (root: string, path: string) {
    const stat = yield* info(paths.join(root, path));

    if (Option.isNone(stat)) {
      return empty;
    }

    if (stat.value.type === "Directory") {
      return yield* directory(root, path);
    }

    return Option.match(
      Option.filter(stat, ({ type }) => type === "File"),
      {
        onNone: () => empty,
        onSome: ({ size }) => ({
          ...empty,
          sized: [{ bytes: Number(size), path }],
        }),
      }
    );
  });

  // Adds what the tree's documents name until they name nothing new.
  const complete = Effect.fnUntraced(function* (
    root: string,
    start: Tree,
    layout: AgentDocsAnalysis.Layout
  ) {
    const tried = new Set<string>();
    let tree = start;

    for (let round = 0; round < maxRounds; round += 1) {
      const wanted = AgentDocsAnalysis.wanted(tree, layout);
      const read = Array.filter(wanted.read, (path) => !tried.has(path));

      const size = Array.filter(
        wanted.size,
        (path) => !tried.has(path) && !Array.contains(read, path)
      );

      if (
        !Array.isReadonlyArrayNonEmpty(read) &&
        !Array.isReadonlyArrayNonEmpty(size)
      ) {
        break;
      }

      for (const path of [...read, ...size]) {
        tried.add(path);
      }

      const found = yield* Effect.all(
        [
          Effect.forEach(read, (path) => file(root, path), { concurrency: 16 }),
          Effect.forEach(size, (path) => anything(root, path), {
            concurrency: 16,
          }),
        ],
        { concurrency: 2 }
      );

      tree = Array.reduce([...found[0], ...found[1]], tree, merge);
    }

    return tree;
  });

  // The project's snapshot and what its documents name outside it.
  const project = Effect.fn("AgentFiles.project")(function* (
    checkout: typeof Project.Project.Type,
    snapshot: typeof SourceSnapshot.SourceSnapshot.Type
  ) {
    return yield* complete(
      checkout.root,
      { files: snapshot.files, links: snapshot.links, sized: [] },
      "project"
    );
  });

  // The skills a package ships under one of the directories skills are kept
  // in: SKILL.md as text, and the rest by size.
  const skillsIn = Effect.fnUntraced(function* (root: string, skills: string) {
    const names = yield* list(paths.join(root, skills));

    const trees = yield* Effect.forEach(names, (name) =>
      Effect.gen(function* () {
        const skill = `${skills}/${name}`;
        const main = yield* file(root, `${skill}/${skillFile}`);

        if (!Array.isReadonlyArrayNonEmpty(main.files)) {
          return empty;
        }

        const all = yield* directory(root, skill);

        return merge(main, {
          ...all,
          sized: Array.filter(
            all.sized,
            ({ path }) => path !== `${skill}/${skillFile}`
          ),
        });
      })
    );

    return Array.reduce(trees, empty, merge);
  });

  const inPackage = Effect.fnUntraced(function* (root: string) {
    const named = yield* Effect.forEach(
      [...memoryNames, ...llmsNames],
      (name) => file(root, name)
    );

    const skills = yield* Effect.forEach(skillRoots, (skills) =>
      skillsIn(root, skills)
    );

    const tree = Array.reduce([...named, ...skills], empty, merge);

    return Array.isReadonlyArrayNonEmpty(tree.files) ||
      Array.isReadonlyArrayNonEmpty(tree.sized)
      ? Option.some(yield* complete(root, tree, "package"))
      : Option.none();
  });

  // The directory of each installed package: in a store of packages, as Bun
  // and pnpm keep them, or else at the top of node_modules.
  const packageDirectories = Effect.fnUntraced(function* (root: string) {
    const modules = paths.join(root, "node_modules");

    const inStores = yield* Effect.forEach(stores, (store) =>
      Effect.map(list(paths.join(modules, store)), (ids) =>
        Array.getSomes(
          Array.map(ids, (id) =>
            Option.map(nameInStore(id), (name) =>
              paths.join(modules, store, id, "node_modules", name)
            )
          )
        )
      )
    );

    const stored = Array.flatten(inStores);

    if (Array.isReadonlyArrayNonEmpty(stored)) {
      return stored;
    }

    const top = yield* list(modules);

    const named = yield* Effect.forEach(
      Array.filter(top, (name) => !String.startsWith(".")(name)),
      (name) =>
        String.startsWith("@")(name)
          ? Effect.map(list(paths.join(modules, name)), (scoped) =>
              Array.map(scoped, (inner) => paths.join(modules, name, inner))
            )
          : Effect.succeed([paths.join(modules, name)])
    );

    // A link at the top is a workspace package, which is the project's own.
    return yield* Effect.filter(Array.flatten(named), (path) =>
      Effect.map(isLink(path), (link) => !link)
    );
  });

  const packages = Effect.fn("AgentFiles.packages")(function* (
    checkout: typeof Project.Project.Type
  ) {
    const directories = yield* packageDirectories(checkout.root);

    const manifests = yield* Effect.forEach(
      directories,
      (root) =>
        Effect.map(
          Effect.option(fs.readFileString(paths.join(root, "package.json"))),
          (text) =>
            Option.map(Option.flatMap(text, decodeManifest), (manifest) => ({
              ...manifest,
              root,
            }))
        ),
      { concurrency: 32 }
    );

    const unique = Array.dedupeWith(
      Array.getSomes(manifests),
      (a, b) => a.name === b.name && a.version === b.version
    );

    const found = yield* Effect.forEach(
      unique,
      ({ name, root, version }) =>
        Effect.map(
          inPackage(root),
          Option.map((tree) => ({ name, tree, version }))
        ),
      { concurrency: 16 }
    );

    const installed: ReadonlyArray<Installed> = Array.sortWith(
      Array.getSomes(found),
      ({ name }) => name,
      Order.String
    );

    yield* Effect.logInfo("installed packages read").pipe(
      Effect.annotateLogs({
        installed: unique.length,
        module: "AgentFiles",
        withDocs: installed.length,
      })
    );

    return { count: unique.length, packages: installed };
  });

  return { packages, project };
});
