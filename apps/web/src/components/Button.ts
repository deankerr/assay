import type { Html } from "effect/ui/html";

import "./Button.css";

// A button that does something to what the page shows. Its label and what a
// click sends are added to what it returns.
export const Button = <M>(
  h: Html.H<M>,
  options: { readonly tone?: "danger" } = {}
) =>
  h.button.class("button").attrs({ "data-tone": options.tone, type: "button" });
