import type * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import {
  Array,
  HashMap,
  HashSet,
  Number,
  Option,
  Order,
  Record,
  String,
  pipe,
} from "effect";

type Graph = typeof ModuleDependencies.ModuleDependencies.Type;

type Module = typeof ModuleDependencies.Module.Type;

type Dependency = typeof ModuleDependencies.Dependency.Type;

// The layout is a grid, not pixels: `x` and `width` count characters of the
// graph's monospace type and `y` counts rows. The stylesheet says how large a
// character and a row are, so the drawing follows the type and density tokens.
export interface Node {
  readonly column: number;
  // The module imports itself through others: it is in one of the cycles.
  readonly cyclic: boolean;
  readonly module: Module;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export interface Edge {
  readonly dependency: Dependency;
  // An SVG path in the same grid, from the importing module to the imported.
  readonly path: string;
}

interface Column {
  readonly depth: number;
  readonly width: number;
  readonly x: number;
}

export interface GraphLayout {
  readonly columns: ReadonlyArray<Column>;
  readonly edges: ReadonlyArray<Edge>;
  readonly height: number;
  // By a module's path: the edges to what it imports, and the edges from what
  // imports it.
  readonly dependencies: HashMap.HashMap<string, ReadonlyArray<Edge>>;
  readonly dependents: HashMap.HashMap<string, ReadonlyArray<Edge>>;
  readonly nodes: ReadonlyArray<Node>;
  readonly width: number;
}

// Characters between two columns, where the curves run.
const gutter = 10;

// Characters a node is wider than its name: the package mark and the padding.
const padding = 4;

// Characters more for the mark of a module that is in a cycle.
const cycleMark = 2;

// Rows above the first node, for the column headings.
const heading = 1;

// How far a curve between two modules of one column leaves the column.
const loop = 5;

// Passes over the columns in each direction. More stop paying off quickly.
const sweeps = 4;

type Columns = ReadonlyArray<Array.NonEmptyReadonlyArray<Module>>;

const byPackageThenName = Order.combine(
  Order.mapInput(Order.String, (module: Module) => module.package),
  Order.mapInput(Order.String, (module: Module) => module.name)
);

const columnsByDepth = (modules: ReadonlyArray<Module>): Columns =>
  pipe(
    Array.groupBy(modules, (module) => `${module.depth}`),
    Record.values,
    Array.sortWith((group) => group[0].depth, Order.Number),
    Array.map((group) => Array.sort(group, byPackageThenName))
  );

const places = (columns: Columns) =>
  HashMap.fromIterable(
    Array.flatMap(columns, (modules, column) =>
      Array.map(
        modules,
        (module, row) => [module.path, { column, row }] as const
      )
    )
  );

const neighbours = (dependencies: ReadonlyArray<Dependency>) =>
  pipe(
    Array.flatMap(dependencies, ({ from, to }) => [
      [from, to] as const,
      [to, from] as const,
    ]),
    Array.groupBy(([path]) => path),
    Record.map(Array.map(([, other]) => other)),
    Record.toEntries,
    HashMap.fromIterable
  );

type Neighbours = ReturnType<typeof neighbours>;

const mean = (values: Array.NonEmptyReadonlyArray<number>): number =>
  Number.sumAll(values) / values.length;

// Orders one column by where each module's neighbours on one side sit, so the
// curves to that side cross less. A module with no neighbour there keeps its
// row.
const reorder = (
  columns: Columns,
  index: number,
  side: "shallower" | "deeper",
  adjacent: Neighbours
): Columns => {
  const placed = places(columns);

  const weigh = (module: Module, row: number): number =>
    pipe(
      HashMap.get(adjacent, module.path),
      Option.getOrElse((): ReadonlyArray<string> => []),
      Array.map((path) => HashMap.get(placed, path)),
      Array.getSomes,
      Array.filter((place) =>
        side === "shallower" ? place.column < index : place.column > index
      ),
      Array.map((place) => place.row),
      Array.match({ onEmpty: () => row, onNonEmpty: mean })
    );

  return Array.map(columns, (modules, column) =>
    column === index
      ? pipe(
          Array.map(modules, (module, row) => ({
            module,
            weight: weigh(module, row),
          })),
          Array.sortWith((weighed) => weighed.weight, Order.Number),
          Array.map((weighed) => weighed.module)
        )
      : modules
  );
};

const untangle = (columns: Columns, adjacent: Neighbours): Columns => {
  const indices = Array.map(columns, (_, index) => index);
  const outward = Array.drop(indices, 1);
  const inward = Array.reverse(Array.dropRight(indices, 1));

  return Array.reduce(Array.range(1, sweeps), columns, (swept) =>
    Array.reduce(
      inward,
      Array.reduce(outward, swept, (columns, index) =>
        reorder(columns, index, "shallower", adjacent)
      ),
      (columns, index) => reorder(columns, index, "deeper", adjacent)
    )
  );
};

const nodesOf = (columns: Columns, cyclic: HashSet.HashSet<string>) => {
  const widths = Array.map(columns, (modules) =>
    Array.max(
      Array.map(
        modules,
        (module) =>
          padding +
          String.length(module.name) +
          (HashSet.has(cyclic, module.path) ? cycleMark : 0)
      ),
      Order.Number
    )
  );

  const placed = Array.map(columns, (modules, column) => {
    const x = Number.sumAll(
      Array.map(Array.take(widths, column), (width) => width + gutter)
    );

    const width = widths[column] ?? padding;

    return {
      column: { depth: modules[0].depth, width, x },
      nodes: Array.map(modules, (module, row) => ({
        column,
        cyclic: HashSet.has(cyclic, module.path),
        module,
        width,
        x,
        y: heading + row,
      })),
    };
  });

  return {
    columns: Array.map(placed, (column) => column.column),
    nodes: Array.flatMap(placed, (column) => column.nodes),
    rows: pipe(
      Array.map(columns, Array.length),
      Array.match({ onEmpty: () => 0, onNonEmpty: Array.max(Order.Number) })
    ),
  };
};

interface Point {
  readonly x: number;
  readonly y: number;
}

const point = ({ x, y }: Point): string =>
  `${Number.round(x, 2)} ${Number.round(y, 2)}`;

// A cubic curve onward to `end` that leaves and arrives level, turning at
// `turn`, or halfway when none is given.
const bend = (start: Point, end: Point, turn = (start.x + end.x) / 2): string =>
  `C${point({ x: turn, y: start.y })} ${point({ x: turn, y: end.y })} ${point(end)}`;

const middle = 0.5;

// A curve leaves the side of the importing module that faces the imported
// one, and turns in the gutter between their columns.
//
// Between columns that are not neighbours it would cross the columns
// between, behind their modules, and seem to end at each. So it runs level
// along the line between two rows, which the stylesheet leaves a gap for,
// where it can be seen to pass.
//
// Two modules of one column import each other in a cycle, and their curve
// loops out of the column's right side: further out going down than going
// up, so the two directions between a pair do not cover each other.
const pathBetween = (from: Node, to: Node): string => {
  const start = { y: from.y + middle };
  const end = { y: to.y + middle };

  if (from.column === to.column) {
    const x = from.x + from.width;
    const out = Math.min(loop, 1 + Math.abs(from.y - to.y));

    return `M${point({ ...start, x })}${bend(
      { ...start, x },
      { ...end, x },
      x + out - (from.y < to.y ? 0 : 1)
    )}`;
  }

  const leftward = from.column > to.column;
  const leave = { ...start, x: leftward ? from.x : from.x + from.width };
  const arrive = { ...end, x: leftward ? to.x + to.width : to.x };

  if (Math.abs(from.column - to.column) === 1) {
    return `M${point(leave)}${bend(leave, arrive)}`;
  }

  const lane = Math.round((start.y + end.y) / 2);
  const reach = leftward ? -gutter : gutter;
  const enter = { x: leave.x + reach, y: lane };
  const exit = { x: arrive.x - reach, y: lane };

  return `M${point(leave)}${bend(leave, enter)}L${point(exit)}${bend(exit, arrive)}`;
};

const edgesBy = (
  edges: ReadonlyArray<Edge>,
  end: (dependency: Dependency) => string
) =>
  pipe(
    Array.groupBy(edges, (edge) => end(edge.dependency)),
    Record.toEntries,
    HashMap.fromIterable
  );

const compute = (graph: Graph): GraphLayout => {
  const { columns, nodes, rows } = nodesOf(
    untangle(columnsByDepth(graph.modules), neighbours(graph.dependencies)),
    HashSet.fromIterable(Array.flatten(graph.cycles))
  );

  const nodeAt = HashMap.fromIterable(
    Array.map(nodes, (node) => [node.module.path, node] as const)
  );

  // A dependency on something that is not a module of the graph has no node
  // to reach, so it is not drawn.
  const edges = pipe(
    Array.map(graph.dependencies, (dependency) =>
      Option.all({
        from: HashMap.get(nodeAt, dependency.from),
        to: HashMap.get(nodeAt, dependency.to),
      }).pipe(
        Option.map(({ from, to }) => ({
          dependency,
          path: pathBetween(from, to),
        }))
      )
    ),
    Array.getSomes
  );

  return {
    columns,
    dependencies: edgesBy(edges, (dependency) => dependency.from),
    dependents: edgesBy(edges, (dependency) => dependency.to),
    edges,
    height: heading + rows,
    nodes,
    width: pipe(
      Array.last(columns),
      Option.match({
        onNone: () => 0,
        onSome: (column) => column.x + column.width + loop + 1,
      })
    ),
  };
};

// A layout is a pure function of the graph, and a view asks for it on every
// render, so each graph's is kept for as long as the graph is.
const computed = new WeakMap<Graph, GraphLayout>();

export const of = (graph: Graph): GraphLayout => {
  const known = computed.get(graph);

  if (known !== undefined) {
    return known;
  }

  const layout = compute(graph);
  computed.set(graph, layout);

  return layout;
};
