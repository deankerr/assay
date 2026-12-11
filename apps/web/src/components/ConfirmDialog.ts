import * as stylex from "@stylexjs/stylex";
import { Function } from "effect";
import type { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { Button } from "./Button.ts";
import { dialogBox } from "./DialogBox.ts";
import { OutcomeLine } from "./OutcomeLine.ts";
import { sx } from "./sx.ts";
import { color, space } from "./tokens.stylex.ts";
import { topLayer } from "./TopLayer.ts";

const styles = stylex.create({
  description: {
    color: color.mutedForeground,
    marginBlockEnd: 0,
    marginBlockStart: space.s2,
    marginInline: 0,
    overflowWrap: "anywhere",
  },
  failure: { marginBlockStart: space.s2 },
});

// A button for something that cannot be undone, which is done only once it is
// confirmed in a dialog. Whoever places it holds whether it is asking.
export const ConfirmDialog = <M>(
  h: Html.H<M>,
  options: {
    // The button that asks: its label, and its name where the label alone
    // does not say what it is about.
    readonly ask: { readonly label: string; readonly name?: string };
    readonly confirm: string;
    readonly description: string;
    // Why what was confirmed was not done.
    readonly failure?: string | undefined;
    readonly key: string;
    readonly onClose: M;
    readonly onConfirm: M;
    readonly onOpen: M;
    readonly open: boolean;
    // What was confirmed is under way.
    readonly pending: boolean;
    readonly title: string;
  }
) =>
  AlertDialog(h, {
    key: options.key,
    onEmit: {
      RequestedClose: () => options.onClose,
      RequestedOpen: () => options.onOpen,
      Settled: Function.constUndefined,
    },
    props: { open: options.open },
    view: (dialog) =>
      h.span.class(sx(dialogBox.root)).children(
        Button(h, { element: dialog.trigger(h.button), tone: "danger" })
          .attr("aria-label", options.ask.name)
          .children(options.ask.label),
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class(sx(dialogBox.backdrop))),
          dialog.viewport(h.div.class(sx(dialogBox.viewport))).children(
            dialog
              .popup(h.div.class(sx(topLayer.content, dialogBox.popup)))
              .children(
                dialog
                  .title(h.h2.class(sx(dialogBox.title)))
                  .children(options.title),
                dialog
                  .description(h.p.class(sx(styles.description)))
                  .children(options.description),
                options.failure !== undefined &&
                  h.div
                    .class(sx(styles.failure))
                    .children(
                      OutcomeLine(h, { failed: true, text: options.failure })
                    ),
                h.div.class(sx(dialogBox.actions)).children(
                  Button(h, {
                    element: dialog.initialFocus(dialog.close(h.button)),
                  }).children("Cancel"),
                  Button(h, {
                    onPress: options.onConfirm,
                    pending: options.pending,
                    tone: "danger",
                  }).children(options.confirm)
                )
              )
          )
        )
      ),
  });
