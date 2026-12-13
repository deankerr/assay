import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import { Effect, Schema } from "effect";
import { RpcClientError } from "effect/rpc";
import { Command } from "effect/ui";

import { ServiceTag } from "../queries/ServiceTag.ts";

// Asks the service to stop, or to start again as the build that is
// deployed, once the tasks it is running have ended.
export class EndService extends Command.Service<EndService>()(
  "web/EndService",
  {
    args: { how: Schema.Literals(["restart", "stop"]) },
    error: RpcClientError.RpcClientError,
    invalidates: () => [ServiceTag],
    success: Schema.Void,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const control = yield* ServiceControl.Client;

      return ({ how }) =>
        how === "restart"
          ? control.RestartService({ now: false })
          : control.StopService({ now: false });
    })
  );
}
