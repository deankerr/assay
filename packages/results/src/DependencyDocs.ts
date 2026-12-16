import * as ResultKind from "@module-viewer/domain/ResultKind";
import { Schema } from "effect";

import * as AgentDocs from "./AgentDocs.ts";

// An installed package that holds something for agents. Its paths are
// relative to the package's own directory.
export const Package = Schema.Struct({
  // Named in a package.json of the project, not only by another package.
  direct: Schema.Boolean,
  docs: AgentDocs.AgentDocs,
  name: Schema.String,
  version: Schema.String,
});

// What the project's installed dependencies hold for agents. It is read from
// node_modules as it was when the project was analysed, which the revision
// does not cover.
export const DependencyDocs = Schema.Struct({
  // How many packages were looked in.
  installed: Schema.Int,
  packages: Schema.Array(Package),
});

export const kind = ResultKind.make({
  id: "dependency-docs",
  schema: DependencyDocs,
  version: 1,
});
