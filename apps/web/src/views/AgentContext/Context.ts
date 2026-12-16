import type * as AgentDocs from "@module-viewer/results/AgentDocs";
import { Array, Number, Option, Order, Schema, String, pipe } from "effect";

// What a project gives agents to read, by when they read it: the instruction
// files at its root and what they import are read at the start of every
// session, as are the name and description of every skill. The rest is read
// when work reaches it: an instruction file further down, a skill that is
// used, a file one points at. Sizes are in bytes.

// A file that an instruction file brings in or points at.
export const Reference = Schema.Struct({
  bytes: Schema.Int,
  files: Schema.Int,
  // An import is read with the file, a mention is only pointed at, and a
  // broken import leads nowhere.
  kind: Schema.Literals(["broken", "import", "mention"]),
  path: Schema.String,
});

export const Instructions = Schema.Struct({
  bytes: Schema.Int,
  // Where work has to be for it to be read: the root for every session.
  directory: Schema.String,
  // The file and everything it imports.
  loaded: Schema.Int,
  path: Schema.String,
  references: Schema.Array(Reference),
});

export const Skill = Schema.Struct({
  // Its name and description, which are read at the start.
  description: Schema.Int,
  directory: Schema.String,
  files: Schema.Int,
  name: Schema.String,
  skillFile: Schema.Int,
  total: Schema.Int,
});

export const Context = Schema.Struct({
  atStart: Schema.Int,
  instructions: Schema.Array(Instructions),
  // Links to a directory of skills, as `from → to`.
  links: Schema.Array(Schema.String),
  skills: Schema.Array(Skill),
});

type Document = typeof AgentDocs.Document.Type;

const encoder = new TextEncoder();

const bytesOf = (text: string): number => encoder.encode(text).length;

const directoryOf = (path: string): string =>
  Option.match(String.lastIndexOf(path, "/"), {
    onNone: () => "",
    onSome: (index) => String.slice(path, 0, index),
  });

// `.claude/CLAUDE.md` is read from the root as well.
const directoryRead = (path: string): string => {
  const directory = directoryOf(path);

  return directory === ".claude" ? "" : directory;
};

const sum = (values: ReadonlyArray<number>) => Number.sumAll(values);

// What a document brings in, at any depth, and what it and those point at.
const referencesOf = (
  start: Document,
  documents: ReadonlyMap<string, Document>
): ReadonlyArray<typeof Reference.Type> => {
  const seen = new Set([start.path]);
  const found: Array<typeof Reference.Type> = [];
  const queue = [start];

  while (Array.isReadonlyArrayNonEmpty(queue)) {
    const [document] = queue.splice(0, 1);

    for (const reference of document?.references ?? []) {
      const target = Option.getOrUndefined(reference.target);
      const path = target?.path ?? reference.written;

      if (seen.has(path)) {
        continue;
      }

      seen.add(path);

      if (target === undefined) {
        found.push({ bytes: 0, files: 0, kind: "broken", path });
        continue;
      }

      found.push({
        bytes: target.bytes,
        files: target.files,
        kind: reference.kind,
        path: target.directory ? `${path}/` : path,
      });

      const imported = documents.get(path);

      if (reference.kind === "import" && imported !== undefined) {
        queue.push(imported);
      }
    }
  }

  return found;
};

const byLoaded = Order.mapInput(
  Order.flip(Order.Number),
  ({ description }: typeof Skill.Type) => description
);

export const derive = (
  docs: typeof AgentDocs.AgentDocs.Type
): typeof Context.Type => {
  const documents = new Map(
    Array.map([...docs.memory, ...docs.imported], (document) => [
      document.path,
      document,
    ])
  );

  const instructions = Array.map(docs.memory, (document) => {
    const references = referencesOf(document, documents);

    return {
      bytes: document.bytes,
      directory: directoryRead(document.path),
      loaded:
        document.bytes +
        sum(
          Array.map(
            Array.filter(references, ({ kind }) => kind === "import"),
            ({ bytes }) => bytes
          )
        ),
      path: document.path,
      references,
    };
  });

  const skills = Array.sort(
    Array.map(docs.skills, (skill) => ({
      description:
        bytesOf(skill.name) +
        Option.match(skill.description, { onNone: () => 0, onSome: bytesOf }),
      directory: skill.directory,
      files: skill.files.length,
      name: skill.name,
      skillFile: pipe(
        Array.findFirst(skill.files, ({ path }) =>
          String.endsWith("/SKILL.md")(path)
        ),
        Option.match({ onNone: () => 0, onSome: ({ bytes }) => bytes })
      ),
      total: sum(Array.map(skill.files, ({ bytes }) => bytes)),
    })),
    Order.combine(
      byLoaded,
      Order.mapInput(Order.String, ({ name }: typeof Skill.Type) => name)
    )
  );

  // Each file once, though two at the root may import the same one.
  const readAtStart = new Map<string, number>();

  for (const { bytes, directory, path, references } of instructions) {
    if (directory === "") {
      readAtStart.set(path, bytes);

      for (const reference of references) {
        if (reference.kind === "import") {
          readAtStart.set(reference.path, reference.bytes);
        }
      }
    }
  }

  return {
    atStart:
      sum(Array.fromIterable(readAtStart.values())) +
      sum(Array.map(skills, ({ description }) => description)),
    instructions,
    links: Array.getSomes(
      Array.map(docs.links, ({ path, resolved }) =>
        Option.map(resolved, (to) => `${path} → ${to}`)
      )
    ),
    skills,
  };
};
