import { Function } from "effect";
import type { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { Button } from "./Button.ts";

import styles from "./ConfirmDialog.module.css";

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
      h.span.class(styles.root).children(
        Button(h, { element: dialog.trigger(h.button), tone: "danger" })
          .attr("aria-label", options.ask.name)
          .children(options.ask.label),
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class(styles.backdrop)),
          dialog.viewport(h.div.class(styles.viewport)).children(
            dialog.popup(h.div.class(styles.popup)).children(
              dialog.title(h.h2.class(styles.title)).children(options.title),
              dialog
                .description(h.p.class(styles.description))
                .children(options.description),
              h.div.class(styles.actions).children(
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
