import { Array, Graph, HashMap, Order, pipe } from "effect";

// A strongly connected component of a directed graph: nodes that all reach
// each other. Its depth is 0 when no edge leaves it, otherwise one more than
// the deepest component an edge leads to.
export interface Component {
  readonly depth: number;
  readonly nodes: ReadonlyArray<Graph.NodeIndex>;
}

// The graph with each component as one node, which has no cycles.
const condense = <N, E>(graph: Graph.DirectedGraph<N, E>) =>
  Graph.directed<ReadonlyArray<Graph.NodeIndex>, undefined>((mutable) => {
    const componentOf = new Map<Graph.NodeIndex, Graph.NodeIndex>();

    for (const nodes of Graph.stronglyConnectedComponents(graph)) {
      const component = Graph.addNode(mutable, nodes);

      for (const node of nodes) {
        componentOf.set(node, component);
      }
    }

    for (const edge of Graph.values(Graph.edges(graph))) {
      const source = componentOf.get(edge.source);
      const target = componentOf.get(edge.target);

      if (source !== undefined && target !== undefined && source !== target) {
        Graph.addEdge(mutable, source, target, undefined);
      }
    }
  });

export const components = <N, E>(
  graph: Graph.DirectedGraph<N, E>
): ReadonlyArray<Component> => {
  const condensed = condense(graph);

  // Topological order puts a component before everything it leads to, so in
  // reverse each one's successors already have their depth.
  const byNode = Array.reduce(
    Array.reverse(Graph.entries(Graph.topo(condensed))),
    HashMap.empty<Graph.NodeIndex, Component>(),
    (known, [component, nodes]) =>
      HashMap.set(known, component, {
        depth: pipe(
          Graph.successors(condensed, component),
          Array.map((successor) => HashMap.get(known, successor)),
          Array.getSomes,
          Array.match({
            onEmpty: () => 0,
            onNonEmpty: (reached) =>
              Array.max(
                Array.map(reached, ({ depth }) => depth),
                Order.Number
              ) + 1,
          })
        ),
        nodes,
      })
  );

  return HashMap.toValues(byNode);
};
