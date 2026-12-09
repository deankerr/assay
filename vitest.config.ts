import { readdirSync } from "node:fs";
import path from "node:path";

import { defineConfig } from "vitest/config";

const packages = path.join(import.meta.dirname, "packages");

export default defineConfig({
  test: {
    projects: readdirSync(packages).map((name) => ({
      extends: true as const,
      test: { name, root: path.join(packages, name) },
    })),
    setupFiles: [path.join(import.meta.dirname, "vitest.setup.ts")],
  },
});
