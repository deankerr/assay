import * as ImportGraph from "@module-viewer/analyses/ImportGraph";
import * as PackageInventory from "@module-viewer/analyses/PackageInventory";
import * as ViewKind from "@module-viewer/domain/ViewKind";
import { Array, Graph, Option, Order, Record, Schema, pipe } from "effect";

import * as SourceModule from "./internal/SourceModule.ts";
import * as Condensation from "./ModuleDependencies/Condensation.ts";

export const kind = ViewKind.make({
  description:
    "Which modules import which, in columns by depth, with import cycles marked.",
  id: "module-dependencies",
  reads: [PackageInventory.kind, ImportGraph.kind],
  title: "Module dependencies",
});

// A source file that is not a test.
export const Module = Schema.Struct({
  // 0 for a module that imports no other module of the project, otherwise one
  // more than the deepest module it imports. Modules that import each other in
  // a cycle share a depth.
  depth: Schema.Int,
  // How many modules import this one, and how many it imports.
  fanIn: Schema.Int,
  fanOut: Schema.Int,
  lines: Schema.Int,
  name: Schema.String,
  package: Schema.String,
  path: Schema.String,
});

// Every import of `to` by `from`, merged into one.
export const Dependency = Schema.Struct({
  from: Schema.String,
  names: Schema.Array(Schema.String),
  to: Schema.String,
  // Every one of those imports is type-only.
  typeOnly: Schema.Boolean,
});

export const ModuleDependencies = Schema.Struct({
  // Each group of modules that import each other in a cycle, by path.
  cycles: Schema.Array(Schema.Array(Schema.String)),
  dependencies: Schema.Array(Dependency),
  modules: Schema.Array(Module),
});

type Described = Pick<
  typeof Module.Type,
  "lines" | "name" | "package" | "path"
>;

// Modules as nodes and each import of one module by another as an edge.
// Imports made by tests, and of anything that is not a module, have no node
// to attach to.
const graphOf = (
  inventory: typeof PackageInventory.PackageInventory.Type,
  imports: typeof ImportGraph.ImportGraph.Type
) =>
  Graph.directed<Described, typeof Dependency.Type>((mutable) => {
    const nodeOf = new Map<string, Graph.NodeIndex>();

    for (const pkg of inventory.packages) {
      for (const file of SourceModule.modules(pkg)) {
        nodeOf.set(
          file.path,
          Graph.addNode(mutable, {
            lines: file.lines,
            name: SourceModule.name(pkg, file),
            package: pkg.name,
            path: file.path,
          })
        );
      }
    }

    for (const { from, names, target, typeOnly } of imports.imports) {
      if (target._tag === "File") {
        const source = nodeOf.get(from);
        const imported = nodeOf.get(target.path);

        if (
          source !== undefined &&
          imported !== undefined &&
          source !== imported
        ) {
          Graph.addEdge(mutable, source, imported, {
            from,
            names,
            to: target.path,
            typeOnly,
          });
        }
      }
    }
  });

const merge = (
  edges: Array.NonEmptyReadonlyArray<Graph.Edge<typeof Dependency.Type>>
): typeof Dependency.Type => ({
  from: edges[0].data.from,
  names: Array.sort(
    Array.dedupe(Array.flatMap(edges, (edge) => edge.data.names)),
    Order.String
  ),
  to: edges[0].data.to,
  typeOnly: Array.every(edges, (edge) => edge.data.typeOnly),
});

export const derive = (
  inventory: typeof PackageInventory.PackageInventory.Type,
  imports: typeof ImportGraph.ImportGraph.Type
): typeof ModuleDependencies.Type => {
  const graph = graphOf(inventory, imports);

  const components = Array.map(
    Condensation.components(graph),
    ({ depth, nodes }) =>
      pipe(
        nodes,
        Array.map((node) =>
          Option.map(Graph.getNode(graph, node), (module) => ({
            ...module,
            depth,
            fanIn: Graph.predecessors(graph, node).length,
            fanOut: Graph.successors(graph, node).length,
          }))
        ),
        Array.getSomes,
        Array.sortWith((module) => module.path, Order.String)
      )
  );

  return {
    cycles: pipe(
      components,
      Array.filter((modules) => modules.length > 1),
      Array.map(Array.map((module) => module.path)),
      Array.sortBy(Array.makeOrder(Order.String))
    ),
    dependencies: pipe(
      Array.fromIterable(Graph.values(Graph.edges(graph))),
      Array.groupBy((edge) => edge.data.from),
      Record.values,
      Array.flatMap((leaving) =>
        Record.values(Array.groupBy(leaving, (edge) => edge.data.to))
      ),
      Array.map(merge),
      Array.sortBy(
        Order.mapInput(Order.String, (dependency) => dependency.from),
        Order.mapInput(Order.String, (dependency) => dependency.to)
      )
    ),
    modules: Array.sortWith(
      Array.flatten(components),
      (module) => module.path,
      Order.String
    ),
  };
};
