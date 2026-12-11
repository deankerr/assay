import * as stylex from "@stylexjs/stylex";
import { Function } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Dialog, Form } from "effect/ui/kit";

import { Button } from "./Button.ts";
import { dialogBox } from "./DialogBox.ts";
import { OutcomeLine } from "./OutcomeLine.ts";
import { sx } from "./sx.ts";
import { space } from "./tokens.stylex.ts";
import { topLayer } from "./TopLayer.ts";

const styles = stylex.create({
  // The fields, one under the other.
  fields: {
    display: "grid",
    gap: space.s3,
    marginBlockStart: space.s3,
  },
});

// A button that opens a dialog to fill in, for making something. Whoever
// places it holds whether it is open and what is typed: `fields` is what
// there is to fill in.
export const FormDialog = <M, F extends View.Children<M>>(
  h: Html.H<M>,
  options: {
    // Why what was submitted was not taken.
    readonly failure?: string | undefined;
    readonly fields: F;
    readonly key: string;
    // The label of the button that opens it.
    readonly label: string;
    readonly onClose: M;
    readonly onOpen: M;
    readonly onSubmit: M;
    readonly open: boolean;
    // What was submitted is under way.
    readonly pending: boolean;
    readonly submit: string;
    readonly title: string;
  }
) =>
  Dialog(h, {
    key: options.key,
    onEmit: {
      RequestedClose: () => options.onClose,
      RequestedOpen: () => options.onOpen,
      Settled: Function.constUndefined,
    },
    props: { open: options.open },
    view: (dialog) =>
      h.span.class(sx(dialogBox.root)).children(
        Button(h, { element: dialog.trigger(h.button) }).children(
          options.label
        ),
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class(sx(dialogBox.backdrop))),
          dialog.viewport(h.div.class(sx(dialogBox.viewport))).children(
            dialog
              .popup(h.div.class(sx(topLayer.content, dialogBox.popup)))
              .children(
                dialog
                  .title(h.h2.class(sx(dialogBox.title)))
                  .children(options.title),
                Form(h, {
                  key: `${options.key}:form`,
                  onEmit: { Submitted: () => options.onSubmit },
                  view: (form) =>
                    form.root(h.form.attr("novalidate", "")).children(
                      h.div.class(sx(styles.fields)).children(
                        options.fields,
                        options.failure !== undefined &&
                          OutcomeLine(h, {
                            failed: true,
                            text: options.failure,
                          })
                      ),
                      h.div.class(sx(dialogBox.actions)).children(
                        Button(h, {
                          element: dialog.close(h.button),
                        }).children("Cancel"),
                        Button(h, {
                          pending: options.pending,
                          type: "submit",
                        }).children(options.submit)
                      )
                    ),
                })
              )
          )
        )
      ),
  });
