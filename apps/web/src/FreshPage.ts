import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import { Effect, Option, Schedule } from "effect";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";

import { buildMeta } from "./internal/shell.ts";

// Keeps an open page the one the service would serve now. The page is of one
// build and the service says which it runs. When they differ, the service
// has been replaced since the page loaded, and the page loads again. Nothing
// else in the app knows of this, and the app holds no input to lose.

// Where the build a page last loaded again for is kept, so that a page which
// still differs afterwards is left alone, not loaded again for ever.
const attempted = "module-viewer:reloaded-for";

const own = Option.fromNullishOr(
  document.querySelector(`meta[name="${buildMeta}"]`)?.getAttribute("content")
);

const running = HttpClient.get(ServiceControl.buildPath).pipe(
  Effect.flatMap(HttpClientResponse.filterStatusOk),
  Effect.flatMap((response) => response.text),
  Effect.option
);

const check = (page: string) =>
  Effect.gen(function* () {
    const service = yield* running;

    // No answer says nothing: the service may be on its way back.
    if (Option.isNone(service) || service.value === page) {
      return;
    }

    if (sessionStorage.getItem(attempted) === service.value) {
      return;
    }

    sessionStorage.setItem(attempted, service.value);
    location.reload();
  });

// Asks every few seconds for as long as the page is open.
export const watch: Effect.Effect<void> = Option.match(own, {
  onNone: () => Effect.void,
  onSome: (page) =>
    check(page).pipe(
      Effect.repeat(Schedule.spaced("3 seconds")),
      Effect.asVoid,
      Effect.provide(FetchHttpClient.layer)
    ),
});
