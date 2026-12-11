import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import { sx } from "./sx.ts";
import { color, line, radius, size, space } from "./tokens.stylex.ts";

const styles = stylex.create({
  base: {
    // What is not to be pressed does not answer the pointer.
    backgroundColor: {
      default: color.surface,
      ":hover": {
        default: color.muted,
        ":is([data-disabled])": color.surface,
      },
    },
    blockSize: size.row,
    borderColor: color.borderStrong,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    color: {
      default: color.foreground,
      ":is([data-disabled])": color.mutedForeground,
    },
    cursor: {
      default: "pointer",
      ":is([data-disabled])": "default",
      ":is([data-pending])": "progress",
    },
    font: "inherit",
    paddingBlock: 0,
    paddingInline: space.s2,
    whiteSpace: "nowrap",
  },
  danger: {
    color: {
      default: color.danger,
      ":is([data-disabled])": color.mutedForeground,
    },
  },
});

const tones = { danger: styles.danger };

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
    readonly tone?: keyof typeof tones;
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
    .class(sx(styles.base, options.tone !== undefined && tones[options.tone]))
    .attr("data-pending", options.pending === true ? "" : undefined);
