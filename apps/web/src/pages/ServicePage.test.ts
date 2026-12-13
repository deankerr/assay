import { describe, it } from "@effect/vitest";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { EndService } from "../commands/EndService.ts";
import { RefreshStored } from "../commands/RefreshStored.ts";
import * as fixtures from "../internal/service.fixture.ts";
import { FollowLog } from "../queries/FollowLog.ts";
import { ReadStatus } from "../queries/ReadStatus.ts";
import { WatchTasks } from "../queries/WatchTasks.ts";
import { ServicePageNoDeps } from "./ServicePage.ts";

const ServicePageTest = ServicePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ReadStatus.layer,
      WatchTasks.layer,
      FollowLog.layer,
      EndService.layer,
      RefreshStored.layer
    )
  )
);

const served = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

const button = (name: string) => HtmlLocator.role("button", { name });

describe("ServicePage", () => {
  it.effect("says which build runs, and that a newer one is deployed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ServicePageTest, {});

      yield* play.expect(Locator.text(fixtures.build.id)).toExist();
      yield* play
        .expect(Locator.attr("data-deployed"))
        .toHaveText(new RegExp(fixtures.deployed.id, "u"));
    }).pipe(Effect.provide(served))
  );

  it.effect("lists the latest lines of the log", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ServicePageTest, {});

      yield* play.expect(Locator.text("result stored")).toExist();
      yield* play.expect(Locator.text("project=shop")).toExist();
    }).pipe(Effect.provide(served))
  );

  it.effect("lists a task once the service has run one", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ServicePageTest, {});

      yield* play
        .expect(Locator.text("The service has run no tasks since it started."))
        .toExist();

      const actions = yield* ProjectActions.Client;

      yield* actions.AnalyzeProject({ project: "shop" });

      yield* play.expect(Locator.text("analysis of shop")).toExist();
      yield* play
        .expect(Locator.attr("data-state", "Succeeded"))
        .toHaveText(/3 of 3 computed/u);
    }).pipe(Effect.provide(served))
  );

  it.effect("says what was asked once a restart is asked for", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ServicePageTest, {});

      yield* play.click(button("Restart"));
      yield* play.expect(HtmlLocator.role("status")).toHaveText(/^Restarting/u);
    }).pipe(Effect.provide(served))
  );
});
