import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";
import { color, line, radius, space, type } from "./tokens.stylex.ts";

const styles = stylex.create({
  detail: {
    marginBlockEnd: 0,
    marginBlockStart: space.s1,
    marginInline: 0,
  },
  root: {
    backgroundColor: color.surface,
    borderColor: color.border,
    borderInlineStartColor: color.borderStrong,
    borderInlineStartWidth: line.emphasis,
    borderRadius: radius.md,
    borderStyle: "solid",
    borderWidth: line.hairline,
    color: color.mutedForeground,
    margin: 0,
    paddingBlock: space.s3,
    paddingInline: space.s4,
  },
  title: {
    color: color.foreground,
    fontSize: type.textSm,
    fontWeight: type.weightStrong,
    margin: 0,
  },
});

const tones = stylex.create({
  danger: { borderInlineStartColor: color.danger },
  warning: { borderInlineStartColor: color.warning },
});

// What a page says in place of what it would show.

export const Loading = <M>(h: Html.H<M>, what: string) =>
  h.p
    .class(sx(styles.root))
    .attr("role", "status")
    .children(`Loading ${what}…`);

// There are none of something.
export const Empty = <M>(h: Html.H<M>, text: string) =>
  h.p.class(sx(styles.root)).children(text);

// Something that is in the way of the page, and a way on from it.
export const Problem = <M>(
  h: Html.H<M>,
  options: {
    readonly detail: string;
    readonly link?: { readonly href: string; readonly label: string };
    readonly title: string;
    readonly tone: keyof typeof tones;
  }
) =>
  h.section
    .class(sx(styles.root, tones[options.tone]))
    .attr("role", "alert")
    .children(
      h.h2.class(sx(styles.title)).children(options.title),
      h.p.class(sx(styles.detail)).children(options.detail),
      options.link !== undefined &&
        h.p
          .class(sx(styles.detail))
          .children(
            h.a.attr("href", options.link.href).children(options.link.label)
          )
    );
