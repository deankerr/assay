import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import { Effect, FileSystem, Layer, Logger, Path } from "effect";

const fileName = "actions.jsonl";

// Appends every log line as JSON to a file in the data directory, beside the
// console output, so what the modules did can be read after the process ends.
// Console output moves to stderr, which leaves stdout to a command's result.
export const layer = Layer.unwrap(
  Effect.gen(function* () {
    const config = yield* ProjectConfig.ProjectConfig;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    yield* fs.makeDirectory(config.dataDirectory, { recursive: true });

    return Layer.merge(
      Logger.layer(
        [
          Logger.toFile(
            Logger.formatJson,
            path.join(config.dataDirectory, fileName),
            { batchWindow: "100 millis" }
          ),
        ],
        { mergeWithExisting: true }
      ),
      Layer.succeed(Logger.LogToStderr, true)
    );
  })
);
