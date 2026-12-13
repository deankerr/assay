import type * as LogEntry from "@module-viewer/service-control/LogEntry";
import type * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import type * as Task from "@module-viewer/service-control/Task";
import * as stylex from "@stylexjs/stylex";
import { Array, DateTime, Layer, Match, Option, Record, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";

import { EndService } from "../commands/EndService.ts";
import { RefreshStored } from "../commands/RefreshStored.ts";
import { Button } from "../components/Button.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.ts";
import { instant, second } from "../components/format.ts";
import { Empty, Loading, Problem } from "../components/Notice.ts";
import { OutcomeLine, unreachable } from "../components/OutcomeLine.ts";
import { Path } from "../components/Path.ts";
import { Section } from "../components/Section.ts";
import { sx } from "../components/sx.ts";
import * as Table from "../components/Table.ts";
import { color, space, type } from "../components/tokens.stylex.ts";
import { serviceControl } from "../internal/service.ts";
import { PageFrame } from "../parts/PageFrame.ts";
import * as Trail from "../parts/Trail.ts";
import { FollowLog } from "../queries/FollowLog.ts";
import { ReadStatus } from "../queries/ReadStatus.ts";
import { WatchTasks } from "../queries/WatchTasks.ts";

const styles = stylex.create({
  danger: { color: color.danger },
  // A line of the log is read across, so it is never wrapped or cut: the
  // table is as wide as its longest line and its section scrolls sideways.
  log: {
    fontFamily: type.mono,
    fontSize: type.textXs,
    inlineSize: "max-content",
    minInlineSize: "100%",
  },
  logScroll: { overflowX: "auto" },
  muted: { color: color.mutedForeground },
  notice: { marginBlockEnd: space.s2 },
  // Wide enough for a task's subject and what it came to.
  tasks: { minInlineSize: "36rem" },
  warning: { color: color.warning },
});

type Status = typeof ServiceControl.Status.Type;

type TaskValue = typeof Task.Task.Type;

type Entry = typeof LogEntry.LogEntry.Type;

const ServicePageMessage = UiSchema.TaggedEnum({
  Asked: { how: Schema.Literals(["restart", "stop"]) },
  ClickedRestart: {},
  FailedAsk: { reason: Schema.String },
  StopAsked: {},
  StopCancelled: {},
  StopConfirmed: {},
  TasksChanged: {},
});

type Message = typeof ServicePageMessage.Type;

// What the last thing asked of the service came to.
const Outcome = Schema.Struct({
  failed: Schema.Boolean,
  text: Schema.String,
});

const describeBuild = (build: Status["build"]): string =>
  build.commit === ""
    ? `${build.id}, run from source`
    : `${build.id}, built ${instant(build.builtAt)}${build.uncommitted ? " with uncommitted changes" : ""}`;

const Fact = <C extends View.Children<Message>>(
  h: Html.H<Message>,
  name: string,
  value: C
) =>
  Table.Row(h, { ruled: true })
    .key(name)
    .children(
      Table.Name(h, { style: styles.muted }).children(name),
      Table.Cell(h).children(value)
    );

// What the service is, and the ways to end it.
const About = (h: Html.H<Message>, status: Status, stopping: boolean) => {
  const ending = h.isRunning(EndService) || status.stopping;

  const waiting = Option.filter(
    status.installed,
    (installed) => installed.id !== status.build.id
  );

  return Section(h, "Service", [
    ConfirmDialog(h, {
      ask: { label: "Stop" },
      confirm: "Stop",
      description:
        "The service stops once the tasks it is running have ended. This page cannot start it again: that is `bun run start`, on the machine it runs on.",
      key: "stop",
      onClose: ServicePageMessage.StopCancelled(),
      onConfirm: ServicePageMessage.StopConfirmed(),
      onOpen: ServicePageMessage.StopAsked(),
      open: stopping,
      pending: ending,
      title: "Stop the service?",
    }),
    Button(h, {
      onPress: ServicePageMessage.ClickedRestart(),
      pending: ending,
    }).children("Restart"),
  ]).children(
    Option.isSome(waiting) &&
      h.p
        .class(sx(styles.notice, styles.warning))
        .attr("data-deployed", "")
        .children(
          `A newer build is deployed: ${describeBuild(waiting.value)}. A restart takes it up.`
        ),
    status.stopping &&
      h.p
        .class(sx(styles.notice, styles.warning))
        .children("Asked to end, and waiting for its tasks."),
    Table.Table(h).children(
      Table.Body(h).children(
        Fact(h, "Build", [describeBuild(status.build)]),
        Fact(h, "Started", [
          h.time
            .attr("datetime", DateTime.formatIso(status.startedAt))
            .children(instant(status.startedAt)),
        ]),
        Fact(h, "Process", [`${status.pid}, on port ${status.port}`]),
        Fact(h, "Home", [Path(h, status.home)])
      )
    )
  );
};

const TaskRow = (h: Html.H<Message>, task: TaskValue) =>
  Table.Row(h, { ruled: true })
    .key(task.id)
    .children(
      Table.Name(h).children(`${task.kind} of ${task.subject}`),
      Table.Cell(h, { muted: true }).children(
        h.time
          .attr("datetime", DateTime.formatIso(task.startedAt))
          .children(instant(task.startedAt))
      ),
      Table.Cell(h)
        .attr("data-state", task.state._tag)
        .children(
          Match.valueTags(task.state, {
            Failed: ({ reason }) =>
              h.span.class(sx(styles.danger)).children(`Failed: ${reason}`),
            Running: () => h.span.children("Running…"),
            Succeeded: ({ summary }) =>
              h.span.class(sx(styles.muted)).children(summary),
          })
        )
    );

const Tasks = (h: Html.H<Message>, tasks: ReadonlyArray<TaskValue>) =>
  Section(h, "Tasks").children(
    Array.match(tasks, {
      onEmpty: () => Empty(h, "The service has run no tasks since it started."),
      onNonEmpty: (listed) =>
        Table.Table(h, { style: styles.tasks }).children(
          Table.Head(h, [
            Table.Column(h).children("Task"),
            Table.Column(h).children("Started"),
            Table.Column(h).children("Outcome"),
          ]),
          Table.Body(h).children(Array.map(listed, (task) => TaskRow(h, task)))
        ),
    })
  );

const isProblem = (entry: Entry): boolean =>
  entry.level === "ERROR" || entry.level === "FATAL";

// One line of the log. The object of a line that is already drawn is kept
// when another is written, so only the new line is built.
const LogRow = (h: Html.H<Message>, entry: Entry) =>
  Table.Row(h)
    .key(`${DateTime.toEpochMillis(entry.timestamp)} ${entry.message}`)
    .children(
      Table.Cell(h, { muted: true, shrink: true }).children(
        h.time
          .attr("datetime", DateTime.formatIso(entry.timestamp))
          .children(second(entry.timestamp))
      ),
      Table.Cell(h, {
        shrink: true,
        style: [
          isProblem(entry) && styles.danger,
          entry.level === "WARN" && styles.warning,
        ],
      }).children(entry.level),
      Table.Cell(h).children(
        entry.message,
        h.span
          .class(sx(styles.muted))
          .children(
            Array.map(
              Record.toEntries(entry.annotations),
              ([key, value]) => ` ${key}=${value}`
            )
          ),
        entry.cause !== null &&
          h.pre.class(sx(styles.danger)).children(entry.cause)
      )
    );

// Newest first, so that what was just written is where the page opens.
const Log = (h: Html.H<Message>, entries: ReadonlyArray<Entry>) =>
  Section(h, "Log").children(
    Array.match(entries, {
      onEmpty: () => Empty(h, "Nothing is logged yet."),
      onNonEmpty: (lines) =>
        h.div
          .class(sx(styles.logScroll))
          .children(
            Table.Table(h, { style: styles.log }).children(
              Table.Head(h, [
                Table.Column(h).children("Time (UTC)"),
                Table.Column(h).children("Level"),
                Table.Column(h).children("Line"),
              ]),
              Table.Body(h).children(
                Array.map(Array.reverse(lines), (entry) => LogRow(h, entry))
              )
            )
          ),
    })
  );

const asked = (how: "restart" | "stop"): string =>
  how === "restart"
    ? "Restarting, once its tasks have ended. The page loads again when a new build answers."
    : "Stopping, once its tasks have ended.";

export const ServicePageNoDeps = Html.component({
  message: ServicePageMessage,
  model: Schema.Struct({
    outcome: Schema.NullOr(Outcome),
    // Whether stopping is being confirmed.
    stopping: Schema.Boolean,
  }),
  name: "ServicePage",
  queries: {
    log: { args: () => ({}), query: FollowLog },
    status: { args: () => ({}), query: ReadStatus },
    tasks: {
      args: () => ({}),
      // The service says of itself what its tasks have changed.
      onChange: () => ServicePageMessage.TasksChanged(),
      query: WatchTasks,
    },
  },
}).make({
  head: () => [Head.title("Service")],
  init: () => ({ outcome: null, stopping: false }),
  update: {
    Asked: ($, { how }) =>
      $.evolve({
        outcome: () => ({ failed: false, text: asked(how) }),
        stopping: () => false,
      }),
    ClickedRestart: ($) =>
      $.evolve({ outcome: () => null }).run(
        EndService.make({ how: "restart" }).pipe(
          Command.match({
            onFailure: ({ message }) =>
              ServicePageMessage.FailedAsk({ reason: unreachable(message) }),
            onSuccess: () => ServicePageMessage.Asked({ how: "restart" }),
          })
        )
      ),
    FailedAsk: ($, { reason }) =>
      $.evolve({
        outcome: () => ({ failed: true, text: reason }),
        stopping: () => false,
      }),
    StopAsked: ($) => $.evolve({ stopping: () => true }),
    StopCancelled: ($) => $.evolve({ stopping: () => false }),
    StopConfirmed: ($) =>
      $.evolve({ outcome: () => null }).run(
        EndService.make({ how: "stop" }).pipe(
          Command.match({
            onFailure: ({ message }) =>
              ServicePageMessage.FailedAsk({ reason: unreachable(message) }),
            onSuccess: () => ServicePageMessage.Asked({ how: "stop" }),
          })
        )
      ),
    TasksChanged: ($) => $.run(RefreshStored.make({}).pipe(Command.asNoop)),
  },
  view: (h, model) =>
    PageFrame(h, {
      children: [
        model.outcome !== null &&
          h.div
            .class(sx(styles.notice))
            .children(OutcomeLine(h, model.outcome)),
        AsyncResult.match(h.queries.status, {
          onFailure: () =>
            Problem(h, {
              detail:
                "It may be stopped, or on its way back. Start it with `bun run start` on the machine it runs on.",
              title: "The service does not answer",
              tone: "danger",
            }),
          onInitial: () => Loading(h, "the service"),
          onSuccess: ({ value }) => About(h, value, model.stopping),
        }),
        AsyncResult.match(h.queries.tasks, {
          onFailure: () => false as const,
          onInitial: () => false as const,
          onSuccess: ({ value }) => Tasks(h, value),
        }),
        AsyncResult.match(h.queries.log, {
          onFailure: () => false as const,
          onInitial: () => false as const,
          onSuccess: ({ value }) => Log(h, value),
        }),
      ],
      trail: Trail.service,
    }),
});

export const ServicePage = ServicePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ReadStatus.layer,
      WatchTasks.layer,
      FollowLog.layer,
      EndService.layer,
      RefreshStored.layer
    ).pipe(Layer.provide(serviceControl))
  )
);
