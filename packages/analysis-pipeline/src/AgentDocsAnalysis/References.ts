import { Array, Option, Order, String, pipe } from "effect";

// The paths a markdown document names, as written. Nothing in a fenced block
// counts. An import is `@` and a path, outside code. A mention is a path in
// inline code or a link's target. Whether either leads anywhere is for the
// caller to find out.

export interface Written {
  readonly kind: "import" | "mention";
  readonly written: string;
}

const fence = /^\s*(?:```|~~~)/u;
const codeSpan = /`(?<path>[^`\n]+)`/gu;
const linkTarget = /\]\((?<path>[^)\s]+)(?:\s+"[^"]*")?\)/gu;
const importMark = /(?:^|\s)@(?<path>[^\s`()<>[\]]+)/gu;

// Characters a path in prose does not hold, and the forms that are not a
// path of the tree: a URL, a home or absolute path, a flag, a variable.
const notAPath = /[\s<>{}*|"'$\\]|:\/\/|^[~/\-@]|^\.{1,2}\/?$/u;
const looksLikeAPath = /\/|\.[A-Za-z0-9]+$/u;

// `docs/a.md#part`, `src/a.ts:12` and the punctuation that ends a sentence
// name the file alone.
const tidy = (written: string): string =>
  pipe(
    written,
    String.replace(/#.*$/u, ""),
    String.replace(/:\d+(?::\d+)?$/u, ""),
    String.replace(/[.,;:!?]+$/u, "")
  );

const candidate = (raw: string): Option.Option<string> => {
  const written = tidy(raw);

  return String.isNonEmpty(written) &&
    !notAPath.test(written) &&
    looksLikeAPath.test(written)
    ? Option.some(written)
    : Option.none();
};

interface Found extends Written {
  readonly at: number;
}

const matches = (
  kind: Written["kind"],
  pattern: RegExp,
  text: string
): ReadonlyArray<Found> =>
  Array.getSomes(
    Array.map(Array.fromIterable(String.matchAll(pattern)(text)), (match) =>
      Option.map(
        Option.flatMap(Option.fromUndefinedOr(match.groups?.path), candidate),
        (written) => ({ at: match.index ?? 0, kind, written })
      )
    )
  );

const byPlace = Order.mapInput(Order.Number, ({ at }: Found) => at);

// In the order they are written. What is inside code is not prose, so an
// `@` or a link there is neither an import nor a link.
const ofLine = (line: string): ReadonlyArray<Written> => {
  const spans = Array.map(
    Array.fromIterable(String.matchAll(codeSpan)(line)),
    (match) => ({
      end: (match.index ?? 0) + match[0].length,
      start: match.index ?? 0,
    })
  );

  const inProse = ({ at }: Found) =>
    !Array.some(spans, ({ end, start }) => at >= start && at < end);

  return Array.map(
    Array.sort(
      [
        ...Array.filter(matches("import", importMark, line), inProse),
        ...matches("mention", codeSpan, line),
        ...Array.filter(matches("mention", linkTarget, line), inProse),
      ],
      byPlace
    ),
    ({ kind, written }) => ({ kind, written })
  );
};

interface Reading {
  readonly inFence: boolean;
  readonly written: ReadonlyArray<Written>;
}

const start: Reading = { inFence: false, written: [] };

// Each path once for each kind, in the order the document names them.
export const of = (content: string): ReadonlyArray<Written> => {
  const { written } = Array.reduce(
    Array.fromIterable(String.linesIterator(content)),
    start,
    (state, line) => {
      if (fence.test(line)) {
        return { ...state, inFence: !state.inFence };
      }

      return state.inFence
        ? state
        : { ...state, written: [...state.written, ...ofLine(line)] };
    }
  );

  return Array.dedupeWith(
    written,
    (a, b) => a.kind === b.kind && a.written === b.written
  );
};
