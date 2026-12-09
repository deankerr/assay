import { Array, String, pipe } from "effect";
import type { Html } from "effect/ui/html";

import "./Revision.css";

const shortLength = 7;

// A revision is a commit id, followed by `+` and a content hash when the tree
// it was read from had uncommitted changes. Each part is shortened.
const short = (revision: string): string =>
  pipe(
    String.split(revision, "+"),
    Array.map(String.slice(0, shortLength)),
    Array.join("+")
  );

export const Revision = <M>(h: Html.H<M>, revision: string) =>
  h.code.class("revision").attr("title", revision).children(short(revision));
