import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import { Effect } from "effect";
import { RpcClientError } from "effect/rpc";
import { Query } from "effect/ui";

import { ServiceTag } from "./ServiceTag.ts";

export class ReadStatus extends Query.Service<ReadStatus>()("web/ReadStatus", {
  error: RpcClientError.RpcClientError,
  staleTime: "5 seconds",
  success: ServiceControl.Status,
  tags: [ServiceTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const control = yield* ServiceControl.Client;

      return () => control.ReadStatus();
    })
  );
}
