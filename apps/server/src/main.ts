#!/usr/bin/env bun
import * as WebBundle from "@module-viewer/web/WebBundle";
import { DateTime, Effect } from "effect";

import { main } from "./service.ts";

// The service run from source, as the `dev` instance runs it: the app is
// bundled when it starts, and every start is a build of its own.
main({
  assets: WebBundle.bundle,
  build: Effect.map(DateTime.now, (startedAt) => ({
    builtAt: startedAt,
    commit: "",
    id: `source-${DateTime.toEpochMillis(startedAt).toString(36)}`,
    uncommitted: true,
  })),
  executable: [process.execPath, Bun.main],
  installed: Effect.succeedNone,
});
