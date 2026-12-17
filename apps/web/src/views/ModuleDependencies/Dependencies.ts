import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Graph, Option, Order, Record, Schema, pipe } from "effect";

import * as SourceModule from "../internal/SourceModule.ts";
import * as Condensation from "./Condensation.ts";

// A source file that is not a test or a declaration file.
export const Module = Schema.Struct({
  // 0 for a module that loads no other module of the project, otherwise one
  // more than the deepest module it loads. Modules that load each other in a
  // cycle share a depth.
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
  // One of those imports is static, so `to` is loaded before `from` runs.
  // Only these make a cycle or a depth.
  loads: Schema.Boolean,
  names: Schema.Array(Schema.String),
  to: Schema.String,
});

// The modules of a project and which of them import which.
export const Dependencies = Schema.Struct({
  // Each group of modules that load each other in a cycle, by path. A cycle
  // that needs an import the compiler removes, or an `import()`, is none.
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

    for (const { form, from, names, target } of imports.imports) {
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
            loads: form === "static",
            names,
            to: target.path,
          });
        }
      }
    }
  });

const merge = (
  edges: Array.NonEmptyReadonlyArray<Graph.Edge<typeof Dependency.Type>>
): typeof Dependency.Type => ({
  from: edges[0].data.from,
  loads: Array.some(edges, (edge) => edge.data.loads),
  names: Array.sort(
    Array.dedupe(Array.flatMap(edges, (edge) => edge.data.names)),
    Order.String
  ),
  to: edges[0].data.to,
});

export const derive = (
  inventory: typeof PackageInventory.PackageInventory.Type,
  imports: typeof ImportGraph.ImportGraph.Type
): typeof Dependencies.Type => {
  const graph = graphOf(inventory, imports);

  // The same nodes, at the same indices, with only the imports that load.
  const loading = Graph.mutate(graph, (mutable) => {
    Graph.filterEdges(mutable, (dependency) => dependency.loads);
  });

  const components = Array.map(
    Condensation.components(loading),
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
