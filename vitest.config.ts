import { readdirSync } from "node:fs";
import path from "node:path";

import compileStyles from "@stylexjs/unplugin/vite";
import { Array, Predicate } from "effect";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vitest/config";

// Every app and package is a project, named for its directory.
const workspaces = ["apps", "packages"].flatMap((group) =>
  readdirSync(path.join(import.meta.dirname, group)).map((name) => ({
    name,
    root: path.join(import.meta.dirname, group, name),
  }))
);

// StyleX's plugin is typed as anything, so what it makes is checked to be a
// plugin, or several.
const isPlugin = (made: unknown): made is Plugin =>
  Predicate.hasProperty(made, "name") && Predicate.isString(made.name);

const made: unknown = compileStyles();

export default defineConfig({
  // The web app writes its styles in its modules, which do not run until
  // StyleX has compiled them.
  plugins: Array.filter(Array.ensure(made), isPlugin),
  test: {
    projects: workspaces.map((test) => ({ extends: true as const, test })),
    setupFiles: [path.join(import.meta.dirname, "vitest.setup.ts")],
  },
});
