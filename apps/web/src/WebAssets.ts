import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import { Array, Effect, FileSystem, Path, Schema, String, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { buildMeta, rootId } from "./internal/shell.ts";

export const assetsPath = "/assets";

// One file of the app as a browser asks for it.
export interface Asset {
  readonly body: Uint8Array;
  readonly contentType: string;
  // The script the page starts from.
  readonly isEntry: boolean;
  readonly path: `${typeof assetsPath}/${string}`;
}

export type Assets = ReadonlyArray<Asset>;

// What a directory of the app's files says of them, beside the files.
const Manifest = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      contentType: Schema.String,
      isEntry: Schema.Boolean,
      path: Schema.TemplateLiteral([assetsPath, "/", Schema.String]),
    })
  ),
  { space: 2 }
);

export const manifestName = "manifest.json";
export const encodeManifest = Schema.encodeEffect(Manifest);

// The name of an asset's file in a directory of them.
export const fileName = (asset: Pick<Asset, "path">): string =>
  String.slice(assetsPath.length + 1)(asset.path);

// The app as `WebBundle.write` left it in a directory.
export const read = Effect.fn("WebAssets.read")(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;

  const listed = yield* files
    .readFileString(paths.join(directory, manifestName))
    .pipe(Effect.flatMap(Schema.decodeEffect(Manifest)));

  return yield* Effect.forEach(
    listed,
    (
      entry
    ): Effect.Effect<Asset, Effect.Error<ReturnType<typeof files.readFile>>> =>
      Effect.map(
        files.readFile(paths.join(directory, fileName(entry))),
        (body) => ({ ...entry, body })
      )
  );
});

const isStylesheet = (asset: Asset): boolean =>
  String.startsWith("text/css")(asset.contentType);

// The page every address of the app is served: the app reads the address and
// draws its route, so a deep link works. It names the build it is of, which
// the page compares with the service's.
const shell = (assets: Assets, build: string): string =>
  Array.join(
    [
      "<!doctype html>",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta name="color-scheme" content="light dark">',
      `<meta name="${buildMeta}" content="${build}">`,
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

// The paths that are not the app's, where a page is never the answer.
const reserved = [ProjectActions.path, ServiceControl.path];

const notFound = HttpServerResponse.empty({ status: 404 });

const isUnder = (path: string, url: string): boolean =>
  url === path ||
  String.startsWith(`${path}/`)(url) ||
  String.startsWith(`${path}?`)(url);

// Adds the app to an `HttpRouter`: its files under `/assets`, and its page at
// every other address a browser may ask for. The paths of the actions are
// left to their own routes.
export const layer = (options: {
  readonly assets: Assets;
  // The id of the build the assets are of.
  readonly build: string;
}) =>
  HttpRouter.use((router) =>
    Effect.gen(function* () {
      const { assets } = options;

      const page = HttpServerResponse.text(shell(assets, options.build), {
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
              headers: {
                "cache-control": "public, max-age=31536000, immutable",
              },
            })
          ),
        { discard: true }
      );
      yield* router.add("GET", `${assetsPath}/*`, notFound);
      yield* router.add("GET", "*", (request) =>
        Effect.succeed(
          Array.some(reserved, (path) => isUnder(path, request.url))
            ? notFound
            : page
        )
      );
    })
  );
