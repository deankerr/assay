import { BunHttpServer } from "@effect/platform-bun";
import { expect, layer } from "@effect/vitest";
import { Effect, Layer, Option, String } from "effect";
import { HttpClient, HttpRouter } from "effect/http";

import * as WebAssets from "./WebAssets.ts";
import * as WebBundle from "./WebBundle.ts";

// The app's routes alone, on a Bun server as the viewer mounts them.
const Served = HttpRouter.serve(
  Layer.unwrap(
    Effect.map(WebBundle.bundle, (assets) =>
      WebAssets.layer({ assets, build: "build-1" })
    )
  ),
  {
    disableListenLog: true,
    disableLogger: true,
  }
).pipe(Layer.provideMerge(BunHttpServer.layerTest));

const get = (path: string) =>
  Effect.gen(function* () {
    const response = yield* HttpClient.get(path);

    return {
      body: yield* response.text,
      contentType: response.headers["content-type"] ?? "",
      status: response.status,
    };
  });

const referenced = (html: string, pattern: RegExp): string =>
  Option.getOrThrow(
    Option.flatMapNullishOr(
      String.match(pattern)(html),
      (match) => match.groups?.path
    )
  );

layer(Served)("WebAssets.layer", (it) => {
  it.effect("serves the shell at the root", () =>
    Effect.gen(function* () {
      const shell = yield* get("/");

      expect(shell.status).toBe(200);
      expect(shell.contentType).toContain("text/html");
      expect(shell.body).toContain('<div id="app">');
      expect(shell.body).toContain('<meta name="build" content="build-1">');
    })
  );

  it.effect("serves the script the shell refers to", () =>
    Effect.gen(function* () {
      const shell = yield* get("/");

      const script = yield* get(
        referenced(shell.body, /<script type="module" src="(?<path>[^"]+)">/u)
      );

      expect(script.status).toBe(200);
      expect(script.contentType).toContain("javascript");
      expect(script.body).toContain("LineCountsPage");
    })
  );

  it.effect("serves the stylesheet the shell refers to", () =>
    Effect.gen(function* () {
      const shell = yield* get("/");

      const stylesheet = yield* get(
        referenced(shell.body, /<link rel="stylesheet" href="(?<path>[^"]+)">/u)
      );

      expect(stylesheet.status).toBe(200);
      expect(stylesheet.contentType).toContain("text/css");
      expect(stylesheet.body).toContain("--color-background");
    })
  );

  it.effect("serves the shell at a deep link, and nothing else", () =>
    Effect.gen(function* () {
      const shell = yield* get("/");
      const deep = yield* get("/projects/shop/views/module-dependencies");
      const rpc = yield* get("/rpc");
      const control = yield* get("/control");
      const missing = yield* get("/assets/missing.js");

      expect(deep).toStrictEqual(shell);
      expect(rpc.status).toBe(404);
      expect(control.status).toBe(404);
      expect(missing.status).toBe(404);
    })
  );
});
