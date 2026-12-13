import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

import { App } from "./App.ts";
import * as FreshPage from "./FreshPage.ts";
import { rootId } from "./internal/shell.ts";
import { AppRoute } from "./routes.ts";

// The browser entry: `WebAssets` bundles this module, and nothing imports it.
// It provides the platform only; each page provides its own domain Layers.
const Main = Layer.suspend(() =>
  BrowserHost.mount(
    App,
    Router.props(AppRoute),
    document.querySelector(`#${rootId}`) ?? document.body
  )
).pipe(
  Layer.provide([
    BrowserRouter.layer({ routes: AppRoute }),
    FetchHttpClient.layer,
  ])
);

Layer.launch(Main).pipe(Effect.runFork);

Effect.runFork(FreshPage.watch);
