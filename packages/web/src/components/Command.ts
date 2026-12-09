import type { Html } from "effect/ui/html";

import "./Command.css";

export const analyzeCommand = (project: string): string =>
  `bun run viewer analyze ${project}`;

// A command to run in a terminal, selected whole by one click.
export const Command = <M>(h: Html.H<M>, command: string) =>
  h.code.class("command").children(command);
