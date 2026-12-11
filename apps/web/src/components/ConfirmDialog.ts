import * as stylex from "@stylexjs/stylex";
import { Function } from "effect";
import type { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { Button } from "./Button.ts";
import { sx } from "./sx.ts";
import {
  color,
  line,
  opacity,
  radius,
  size,
  space,
  type,
} from "./tokens.stylex.ts";
import { topLayer } from "./TopLayer.ts";

const styles = stylex.create({
  actions: {
    display: "flex",
    gap: space.s2,
    justifyContent: "flex-end",
    marginBlockStart: space.s4,
  },
  backdrop: {
    backgroundColor: color.foreground,
    inset: 0,
    opacity: opacity.dimmed,
    position: "fixed",
  },
  description: {
    color: color.mutedForeground,
    marginBlockEnd: 0,
    marginBlockStart: space.s2,
    marginInline: 0,
    overflowWrap: "anywhere",
  },
  popup: {
    backgroundColor: color.surface,
    borderColor: color.borderStrong,
    borderRadius: radius.md,
    borderStyle: "solid",
    borderWidth: line.hairline,
    inlineSize: "100%",
    maxInlineSize: size.dialog,
    padding: space.s4,
  },
  // Only what holds the button and the dialog, with no box of its own.
  root: { display: "contents" },
  title: {
    fontSize: type.textMd,
    fontWeight: type.weightStrong,
    lineHeight: type.leadingTight,
    margin: 0,
  },
  viewport: {
    display: "grid",
    inset: 0,
    padding: space.s4,
    placeItems: "center",
    position: "fixed",
  },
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
      h.span.class(sx(styles.root)).children(
        Button(h, { element: dialog.trigger(h.button), tone: "danger" })
          .attr("aria-label", options.ask.name)
          .children(options.ask.label),
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class(sx(styles.backdrop))),
          dialog.viewport(h.div.class(sx(styles.viewport))).children(
            dialog
              .popup(h.div.class(sx(topLayer.content, styles.popup)))
              .children(
                dialog
                  .title(h.h2.class(sx(styles.title)))
                  .children(options.title),
                dialog
                  .description(h.p.class(sx(styles.description)))
                  .children(options.description),
                h.div.class(sx(styles.actions)).children(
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
