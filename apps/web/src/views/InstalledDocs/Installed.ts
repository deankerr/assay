import type * as AgentDocs from "@module-viewer/results/AgentDocs";
import type * as DependencyDocs from "@module-viewer/results/DependencyDocs";
import { Array, Number, Order, Schema, String } from "effect";

// What the installed packages hold for agents, none of which an agent reads
// unless it is pointed at it. Sizes are in bytes.

// An instruction file, an llms.txt or a skill, in a package.
export const Doc = Schema.Struct({
  bytes: Schema.Int,
  files: Schema.Int,
  kind: Schema.Literals(["instructions", "llms", "skill"]),
  // The file's path in the package, or the skill's name.
  name: Schema.String,
  // What it points at, each file once.
  pointsAt: Schema.Int,
  pointsAtFiles: Schema.Int,
});

export const Package = Schema.Struct({
  bytes: Schema.Int,
  direct: Schema.Boolean,
  docs: Schema.Array(Doc),
  name: Schema.String,
  version: Schema.String,
});

export const Installed = Schema.Struct({
  installed: Schema.Int,
  packages: Schema.Array(Package),
});

type Target = typeof AgentDocs.Target.Type;

const sum = (values: ReadonlyArray<number>) => Number.sumAll(values);

// The targets of the references, without those inside a directory that is
// itself among them.
const pointedAt = (
  references: ReadonlyArray<typeof AgentDocs.Reference.Type>
): ReadonlyArray<Target> => {
  const targets = Array.dedupeWith(
    Array.getSomes(Array.map(references, ({ target }) => target)),
    (a, b) => a.path === b.path
  );

  const directories = Array.filter(targets, ({ directory }) => directory);

  return Array.filter(
    targets,
    ({ path }) =>
      !Array.some(directories, (directory) =>
        String.startsWith(`${directory.path}/`)(path)
      )
  );
};

const documentDoc =
  (kind: "instructions" | "llms") =>
  (document: typeof AgentDocs.Document.Type): typeof Doc.Type => {
    const targets = pointedAt(document.references);

    return {
      bytes: document.bytes,
      files: 1,
      kind,
      name: document.path,
      pointsAt: sum(Array.map(targets, ({ bytes }) => bytes)),
      pointsAtFiles: sum(Array.map(targets, ({ files }) => files)),
    };
  };

const skillDoc = (skill: typeof AgentDocs.Skill.Type): typeof Doc.Type => ({
  bytes: sum(Array.map(skill.files, ({ bytes }) => bytes)),
  files: skill.files.length,
  kind: "skill",
  name: skill.name,
  pointsAt: 0,
  pointsAtFiles: 0,
});

const order = Order.combine(
  Order.mapInput(
    Order.flip(Order.Boolean),
    ({ direct }: typeof Package.Type) => direct
  ),
  Order.mapInput(Order.String, ({ name }: typeof Package.Type) => name)
);

export const derive = (
  docs: typeof DependencyDocs.DependencyDocs.Type
): typeof Installed.Type => ({
  installed: docs.installed,
  packages: Array.sort(
    Array.map(docs.packages, (pkg) => {
      const found = [
        ...Array.map(pkg.docs.memory, documentDoc("instructions")),
        ...Array.map(pkg.docs.llms, documentDoc("llms")),
        ...Array.map(pkg.docs.skills, skillDoc),
      ];

      return {
        bytes: sum(Array.map(found, ({ bytes }) => bytes)),
        direct: pkg.direct,
        docs: found,
        name: pkg.name,
        version: pkg.version,
      };
    }),
    order
  ),
});
