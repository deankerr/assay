import { Array } from "effect";

// The identity of one way of looking at a project: what it is called, what it
// shows, and the ids of the result kinds it is derived from. A view can be
// shown for a project once a result of each of those kinds is stored.
export interface ViewKind<Id extends string = string> {
  readonly description: string;
  readonly id: Id;
  readonly reads: ReadonlyArray<string>;
  readonly title: string;
}

export const make = <const Id extends string>(
  kind: ViewKind<Id>
): ViewKind<Id> => kind;

// The ids of the result kinds a view reads that are not among those stored.
// None means the view can be shown.
export const missing = (
  kind: ViewKind,
  stored: ReadonlyArray<string>
): ReadonlyArray<string> =>
  Array.filter(kind.reads, (id) => !Array.contains(stored, id));
