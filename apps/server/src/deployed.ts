#!/usr/bin/env bun
import * as Build from "@module-viewer/service-control/Build";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { Effect, FileSystem, Option, Path } from "effect";

import * as BuildLayout from "./BuildLayout.ts";
import { main } from "./service.ts";

// The description of the build, which `scripts/build.ts` writes into the
// entry in place of this name. This file only runs as a build.
declare const MODULE_VIEWER_BUILD: string;

const beside = Effect.fn(function* (name: string) {
  const paths = yield* Path.Path;

  return paths.join(paths.dirname(Bun.main), name);
});

// The service as a build: one file, with the app's files, the packages it
// does not hold and a description of the build beside it.
main({
  assets: Effect.flatMap(beside(BuildLayout.web), WebAssets.read),
  build: Effect.orDie(Effect.fromOption(Build.fromJson(MODULE_VIEWER_BUILD))),
  executable: [process.execPath, Bun.main],
  // The description beside the entry is replaced by the next deploy,
  // while this process is still the build it started as.
  installed: Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const text = yield* files.readFileString(yield* beside(BuildLayout.build));

    return Build.fromJson(text);
  }).pipe(Effect.orElseSucceed(() => Option.none<typeof Build.Build.Type>())),
});
