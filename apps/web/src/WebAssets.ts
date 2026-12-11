import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Array, Effect, Schema, String, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { rootId } from "./internal/shell.ts";
import * as StyleCompiler from "./internal/style-compiler.ts";

// The browser entry did not bundle, so there is no app to serve.
export class BundleFailed extends Schema.TaggedError<
  BundleFailed,
  { readonly brand: unique symbol }
>()("BundleFailed", {
  reason: Schema.String,
}) {}

const assetsPath = "/assets";

// The app's JavaScript and its stylesheets: the one Bun gathers from the
// stylesheets the modules import, then the one the styles written in the
// modules compile to. Nothing is written to disk. Every name carries a hash
// of its content, so a browser may keep a file for good.
const bundle = Effect.gen(function* () {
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
        path: `${assetsPath}/${pipe(output.path, String.replace("./", ""))}` as const,
      })
    )
  );

  const compiled = styles.stylesheet();

  return [
    ...bundled,
    {
      body: new TextEncoder().encode(compiled),
      contentType: "text/css;charset=utf-8",
      isEntry: false,
      path: `${assetsPath}/styles-${Bun.hash(compiled).toString(36)}.css` as const,
    },
  ];
});

type Assets = Effect.Success<typeof bundle>;

const isStylesheet = (asset: Assets[number]): boolean =>
  String.startsWith("text/css")(asset.contentType);

// The page every address of the app is served: the app reads the address and
// draws its route, so a deep link works.
const shell = (assets: Assets): string =>
  Array.join(
    [
      "<!doctype html>",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta name="color-scheme" content="light dark">',
      "<title>module-viewer</title>",
      ...pipe(
        Array.filter(assets, isStylesheet),
        Array.map((asset) => `<link rel="stylesheet" href="${asset.path}">`)
      ),
      ...pipe(
        Array.filter(assets, (asset) => asset.isEntry),
        Array.map(
          (asset) => `<script type="module" src="${asset.path}"></script>`
        )
      ),
      "</head>",
      `<body><div id="${rootId}"></div></body>`,
      "</html>",
    ],
    "\n"
  );

const notFound = HttpServerResponse.empty({ status: 404 });

const isUnder = (path: string, url: string): boolean =>
  url === path ||
  String.startsWith(`${path}/`)(url) ||
  String.startsWith(`${path}?`)(url);

// Adds the app to an `HttpRouter`: its files under `/assets`, and its page at
// every other address a browser may ask for. The path of the actions is left to the
// RPC routes.
export const layer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const assets = yield* bundle;

    const page = HttpServerResponse.text(shell(assets), {
      contentType: "text/html",
      headers: { "cache-control": "no-cache" },
    });

    yield* Effect.forEach(
      assets,
      (asset) =>
        router.add(
          "GET",
          asset.path,
          HttpServerResponse.uint8Array(asset.body, {
            contentType: asset.contentType,
            headers: { "cache-control": "public, max-age=31536000, immutable" },
          })
        ),
      { discard: true }
    );
    yield* router.add("GET", `${assetsPath}/*`, notFound);
    yield* router.add("GET", "*", (request) =>
      Effect.succeed(
        isUnder(ProjectActions.path, request.url) ? notFound : page
      )
    );
  })
);
