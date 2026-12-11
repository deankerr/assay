import type { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import styles from "./Button.module.css";

// A button that does something to what the page shows. Its label is added to
// what it returns. While `pending`, what it does is under way: it keeps the
// focus and takes no press.
export const Button = <M>(
  h: Html.H<M>,
  options: {
    readonly disabled?: boolean;
    // Another part's button, such as a dialog's trigger, to draw as this one.
    readonly element?: Kit.ButtonElement<M>;
    readonly onPress?: M;
    readonly pending?: boolean;
    readonly tone?: "danger";
    readonly type?: "button" | "submit";
  } = {}
) =>
  Kit.Button(h, {
    element: options.element,
    onPress: options.onPress,
    props: {
      disabled: options.disabled === true || options.pending === true,
      focusableWhenDisabled: options.pending === true,
      type: options.type,
    },
  })
    .class(styles.button)
    .attrs({
      "data-pending": options.pending === true ? "" : undefined,
      "data-tone": options.tone,
    });
