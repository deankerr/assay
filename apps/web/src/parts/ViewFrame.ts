import * as stylex from "@stylexjs/stylex";
import { Array } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Loading } from "../components/Notice.ts";
import { sx } from "../components/sx.ts";
import { color } from "../components/tokens.stylex.ts";
import type * as ViewData from "../queries/ViewData.ts";
import type * as ViewKind from "../views/ViewKind.ts";
import { Failure } from "./Failure.ts";
import { PageFrame } from "./PageFrame.ts";
import { Revision } from "./Revision.ts";
import * as Trail from "./Trail.ts";

const styles = stylex.create({
  // At the far end of the bar from where the page sits.
  summary: {
    color: color.mutedForeground,
    fontVariantNumeric: "tabular-nums",
    margin: 0,
    marginInlineStart: "auto",
  },
});

// The page of one view of a project, in each state its data can be in. Once
// the data has arrived the bar names the revision it was derived from and
// sums it up, `content` draws it, and `tools` is what steers the drawing.
export const ViewFrame = <
  M,
  A,
  C extends View.Children<M>,
  T extends View.Children<M> = [],
>(
  h: Html.H<M>,
  options: {
    readonly content: (data: A) => C;
    readonly kind: ViewKind.ViewKind;
    readonly project: string;
    readonly shown: AsyncResult.AsyncResult<
      { readonly data: A; readonly revision: string },
      typeof ViewData.Failure.Type
    >;
    readonly summary: (data: A) => ReadonlyArray<string>;
    readonly tools?: (data: A) => T;
    readonly wide?: boolean;
  }
) => {
  const frame = {
    trail: Trail.view(options.project, options.kind),
    wide: options.wide === true,
  };

  return AsyncResult.match(options.shown, {
    onFailure: (failure) =>
      PageFrame(h, { ...frame, children: [Failure(h, failure)] }),
    onInitial: () =>
      PageFrame(h, {
        ...frame,
        children: [Loading(h, options.kind.title)],
      }),
    onSuccess: ({ value: { data, revision } }) =>
      PageFrame(h, {
        ...frame,
        children: options.content(data),
        tools: options.tools?.(data),
        status: [
          Revision(h, revision),
          h.p
            .class(sx(styles.summary))
            .children(Array.join(options.summary(data), " · ")),
        ],
      }),
  });
};
