import { Array, Option, Order, pipe } from "effect";
import type { Html } from "effect/ui/html";

import "./PackagePalette.css";

// The categorical tokens there are. A package past the last one is `other`,
// since a colour used twice would name two packages.
const slots = 8;

// A project's packages in the order they take the categorical tokens. A
// package keeps its token in every view of the project, because the order is
// the packages' names and not the order a view happens to list them in.
export const make = (packages: ReadonlyArray<string>): ReadonlyArray<string> =>
  Array.sort(Array.dedupe(packages), Order.String);

export const category = (
  palette: ReadonlyArray<string>,
  name: string
): string =>
  pipe(
    Array.findFirstIndex(palette, (other) => other === name),
    Option.filter((index) => index < slots),
    Option.match({
      onNone: () => "other",
      onSome: (index) => `${index + 1}`,
    })
  );

// Marks an element, and what is inside it, as drawn in a package's colour.
export const Swatch = <M>(h: Html.H<M>, category: string) =>
  h.span.class("swatch").attrs({
    "aria-hidden": "true",
    "data-category": category,
  });
