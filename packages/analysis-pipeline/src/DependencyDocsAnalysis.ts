import type * as DependencyDocs from "@module-viewer/results/DependencyDocs";
import { Array, Option, Record, Schema, String, pipe } from "effect";

import * as AgentDocsAnalysis from "./AgentDocsAnalysis/AgentDocsAnalysis.ts";
import type * as SourceSnapshot from "./SourceSnapshot.ts";

// What the packages a project has installed hold for agents, each package
// read as a tree of its own.

export interface Installed {
  // How many packages were looked in.
  readonly count: number;
  readonly packages: ReadonlyArray<{
    readonly name: string;
    readonly tree: AgentDocsAnalysis.Tree;
    readonly version: string;
  }>;
}

const Dependencies = Schema.Record(Schema.String, Schema.Unknown);

const Manifest = Schema.fromJsonString(
  Schema.Struct({
    dependencies: Schema.optionalKey(Dependencies),
    devDependencies: Schema.optionalKey(Dependencies),
    optionalDependencies: Schema.optionalKey(Dependencies),
    peerDependencies: Schema.optionalKey(Dependencies),
  })
);

const decodeManifest = Schema.decodeUnknownOption(Manifest);

const isManifest = (path: string) =>
  path === "package.json" || String.endsWith("/package.json")(path);

// Every package a package.json of the project names.
const named = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type
): ReadonlySet<string> =>
  new Set(
    pipe(
      Array.filter(snapshot.files, ({ path }) => isManifest(path)),
      Array.flatMap(({ content }) =>
        Option.match(decodeManifest(content), {
          onNone: () => [],
          onSome: (manifest) =>
            Array.flatMap(
              [
                manifest.dependencies,
                manifest.devDependencies,
                manifest.optionalDependencies,
                manifest.peerDependencies,
              ],
              (dependencies) =>
                dependencies === undefined ? [] : Record.keys(dependencies)
            ),
        })
      )
    )
  );

export const run = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  installed: Installed
): typeof DependencyDocs.DependencyDocs.Type => {
  const direct = named(snapshot);

  return {
    installed: installed.count,
    packages: pipe(
      installed.packages,
      Array.map(({ name, tree, version }) => ({
        direct: direct.has(name),
        docs: AgentDocsAnalysis.run(tree, "package"),
        name,
        version,
      })),
      Array.filter(
        ({ docs }) =>
          Array.isReadonlyArrayNonEmpty(docs.memory) ||
          Array.isReadonlyArrayNonEmpty(docs.llms) ||
          Array.isReadonlyArrayNonEmpty(docs.skills)
      )
    ),
  };
};
