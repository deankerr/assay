import type * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Array } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type * as ViewerClient from "../services/ViewerClient.ts";
import { Failure, Loading } from "./Notice.ts";
import { PageFrame } from "./PageFrame.ts";
import { Revision } from "./Revision.ts";
import * as Trail from "./Trail.ts";

// The page of one view of a project, in each state its data can be in. Once
// the data has arrived the bar names the revision it was derived from and
// sums it up, and `content` draws it.
export const ViewFrame = <M, A, C extends View.Children<M>>(
  h: Html.H<M>,
  options: {
    readonly content: (data: A) => C;
    readonly kind: (typeof ViewerApi.views)[number];
    readonly project: string;
    readonly shown: AsyncResult.AsyncResult<
      { readonly data: A; readonly revision: string },
      typeof ViewerApi.ViewError.Type | ViewerClient.RequestFailed
    >;
    readonly summary: (data: A) => ReadonlyArray<string>;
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
        status: [
          Revision(h, revision),
          h.p
            .class("frame-summary")
            .children(Array.join(options.summary(data), " · ")),
        ],
      }),
  });
};
