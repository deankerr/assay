import { Array, Effect, FileSystem, Path, Schema, String, pipe } from "effect";

import * as StyleCompiler from "./internal/style-compiler.ts";
import * as WebAssets from "./WebAssets.ts";

// The browser entry did not bundle, so there is no app to serve.
export class BundleFailed extends Schema.TaggedError<
  BundleFailed,
  { readonly brand: unique symbol }
>()("BundleFailed", {
  reason: Schema.String,
}) {}

// The app's JavaScript and its stylesheets: the one Bun gathers from the
// stylesheets the modules import, then the one the styles written in the
// modules compile to. Every name carries a hash of its content, so a browser
// may keep a file for good.
export const bundle = Effect.gen(function* () {
  const styles = yield* Effect.fromOption(StyleCompiler.make()).pipe(
    Effect.mapError(
      () => new BundleFailed({ reason: "The style compiler has changed." })
    )
  );

  const built = yield* Effect.promise(() =>
    Bun.build({
      entrypoints: [Bun.fileURLToPath(import.meta.resolve("./main.ts"))],
      minify: true,
      naming: "[name]-[hash].[ext]",
      plugins: [styles.plugin],
      sourcemap: "linked",
      target: "browser",
      throw: false,
    })
  );

  if (!built.success) {
    return yield* new BundleFailed({
      reason: Array.join(
        Array.map(built.logs, (log) => log.message),
        "\n"
      ),
    });
  }

  const bundled = yield* Effect.forEach(built.outputs, (output) =>
    Effect.map(
      Effect.promise(() => output.arrayBuffer()),
      (buffer) => ({
        body: new Uint8Array(buffer),
        contentType: output.type,
        isEntry: output.kind === "entry-point",
        path: `${WebAssets.assetsPath}/${pipe(output.path, String.replace("./", ""))}` as const,
      })
    )
  );

  const compiled = styles.stylesheet();

  const assets: WebAssets.Assets = [
    ...bundled,
    {
      body: new TextEncoder().encode(compiled),
      contentType: "text/css;charset=utf-8",
      isEntry: false,
      path: `${WebAssets.assetsPath}/styles-${Bun.hash(compiled).toString(36)}.css` as const,
    },
  ];

  return assets;
});

// Bundles the app into a directory, which `WebAssets.read` serves from. This
// is how a build carries the app, so that it needs no source to run.
export const write = Effect.fn("WebBundle.write")(function* (
  directory: string
) {
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const assets = yield* bundle;

  yield* files.makeDirectory(directory, { recursive: true });

  yield* Effect.forEach(
    assets,
    (asset) =>
      files.writeFile(
        paths.join(directory, WebAssets.fileName(asset)),
        asset.body
      ),
    { discard: true }
  );

  yield* files.writeFileString(
    paths.join(directory, WebAssets.manifestName),
    yield* WebAssets.encodeManifest(assets)
  );
});
