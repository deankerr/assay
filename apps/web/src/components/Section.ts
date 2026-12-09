import type { Html } from "effect/ui/html";

import "./Section.css";

// A titled part of a page. What it holds is added to what it returns.
export const Section = <M>(h: Html.H<M>, title: string) =>
  h.section
    .class("section")
    .children(h.h2.class("section-title").children(title));
