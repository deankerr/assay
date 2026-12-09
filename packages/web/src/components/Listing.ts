import { Array } from "effect";
import type { Html } from "effect/ui/html";

import "./Listing.css";

// A table of the items there are of one thing, such as a project's views.
// Every list in the app is drawn as one, so they read alike. The rows are
// added to what it returns, in a `tbody`.
export const Listing = <M>(h: Html.H<M>, columns: ReadonlyArray<string>) =>
  h.table
    .class("listing")
    .children(
      h.thead(
        h.tr(
          Array.map(columns, (column) =>
            h.th.key(column).attr("scope", "col").children(column)
          )
        )
      )
    );
