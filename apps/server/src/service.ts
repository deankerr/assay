import { BunRuntime, BunServices } from "@effect/platform-bun";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as ProjectActionsHandlers from "@module-viewer/project-actions/ProjectActionsHandlers";
import type * as Build from "@module-viewer/service-control/Build";
import * as Instance from "@module-viewer/service-control/Instance";
import * as ServiceHost from "@module-viewer/service-control/ServiceHost";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { ByteSize, Effect, Layer, Path } from "effect";
import type { FileSystem, Option } from "effect";
import { Command, Flag } from "effect/cli";
import { RpcServer } from "effect/rpc";

// What differs between the service run from source and a build of it.
export interface Kind<E> {
  // The app's files, read or bundled when the service starts.
  readonly assets: Effect.Effect<
    WebAssets.Assets,
    E,
    FileSystem.FileSystem | Path.Path
  >;
  readonly build: Effect.Effect<typeof Build.Build.Type>;
  // The program and its leading parameters, as this process was started.
  readonly executable: readonly [string, ...ReadonlyArray<string>];
  readonly installed: Effect.Effect<
    Option.Option<typeof Build.Build.Type>,
    never,
    FileSystem.FileSystem | Path.Path
  >;
}

// The one long-running process of an instance. It performs the actions for
// every client, and serves the web app, which is one of them. It is started
// by the scripts, which know the instances. Its home and its port are always
// given, so that a second service is never started by leaving them out.
export const main = <E>(kind: Kind<E>) => {
  BunRuntime.runMain(
    Command.make(
      "module-viewer-server",
      {
        home: Flag.String("home").pipe(
          Flag.withDescription(
            "The directory of the instance: its data, its logs and its record"
          )
        ),
        hostname: Flag.String("hostname").pipe(
          Flag.withDescription("The address to listen on"),
          Flag.withDefault("0.0.0.0")
        ),
        port: Flag.Int("port").pipe(
          Flag.withAlias("p"),
          Flag.withDescription("The port to listen on")
        ),
        replace: Flag.Int("replace").pipe(
          Flag.withDescription(
            "The process of the service this one takes over from"
          ),
          Flag.optional
        ),
      },
      ({ home: given, hostname, port, replace }) =>
        Effect.gen(function* () {
          const paths = yield* Path.Path;
          const home = paths.resolve(given);
          const build = yield* kind.build;
          const assets = yield* kind.assets;

          const services = yield* Effect.context<
            FileSystem.FileSystem | Path.Path
          >();

          // The actions at their own path, and the web app at every other
          // address.
          const routes = Layer.mergeAll(
            RpcServer.layerHttp({
              group: ProjectActions.ProjectActions,
              path: ProjectActions.path,
              protocol: ProjectActions.protocol,
            }).pipe(
              Layer.provide(
                ProjectActionsHandlers.layerFiles({
                  directory: Instance.dataDirectory(home),
                })
              ),
              Layer.provide(ProjectActions.serialization)
            ),
            WebAssets.layer({ assets, build: build.id })
          );

          yield* ServiceHost.run({
            build,
            command: [
              ...kind.executable,
              "--home",
              home,
              "--hostname",
              hostname,
              "--port",
              `${port}`,
            ],
            home,
            hostname,
            installed: Effect.provideContext(kind.installed, services),
            log: { keep: 5, maxBytes: ByteSize.mebibytes(5) },
            port,
            replace,
            routes,
          });
        })
    ).pipe(
      Command.withDescription(
        "Performs the actions on the projects in its home, and serves the web app"
      ),
      Command.run({ version: "0.0.0" }),
      Effect.provide(BunServices.layer)
    )
  );
};
