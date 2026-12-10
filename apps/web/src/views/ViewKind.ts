import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import type * as Revision from "@module-viewer/domain/Revision";
import { Array, DateTime, Option, Order, Record, Result, pipe } from "effect";

// The identity of one way of looking at a project: what it is called, what it
// shows, and the kinds of result it is derived from.
export interface ViewKind<Id extends string = string> {
  readonly description: string;
  readonly id: Id;
  readonly reads: ReadonlyArray<ResultKind.Identity>;
  readonly title: string;
}

export const make = <const Id extends string>(
  view: ViewKind<Id>
): ViewKind<Id> => view;

type Entry = typeof ResultEntry.ResultEntry.Type;

const isOf = (entry: Entry, kind: ResultKind.Identity) =>
  entry.kind === kind.id && entry.version === kind.version;

// A view is derived from results of one revision, so it can be shown at a
// revision only if every kind it reads is stored for it. This is the newest
// such revision among what is stored for a project. When there is none, it is
// the kinds that the newest revision lacks, or every kind when nothing is
// stored.
export const available = (
  view: ViewKind,
  entries: ReadonlyArray<Entry>
): Result.Result<
  typeof Revision.Revision.Type,
  ReadonlyArray<ResultKind.Identity>
> => {
  const revisions = pipe(
    Array.groupBy(entries, (entry) => entry.revision),
    Record.toEntries,
    Array.map(([revision, stored]) => ({
      missing: Array.filter(
        view.reads,
        (kind) => !Array.some(stored, (entry) => isOf(entry, kind))
      ),
      revision,
      storedAt: Array.max(
        Array.map(stored, (entry) => entry.storedAt),
        DateTime.Order
      ),
    }))
  );

  const newestFirst = Array.sortWith(
    revisions,
    ({ storedAt }) => storedAt,
    Order.flip(DateTime.Order)
  );

  return Option.match(
    Array.findFirst(newestFirst, ({ missing }) =>
      Array.isReadonlyArrayEmpty(missing)
    ),
    {
      onNone: () =>
        Result.fail(
          Option.match(Array.head(newestFirst), {
            onNone: () => view.reads,
            onSome: ({ missing }) => missing,
          })
        ),
      onSome: ({ revision }) => Result.succeed(revision),
    }
  );
};
