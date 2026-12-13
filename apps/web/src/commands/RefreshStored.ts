import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { ServiceTag } from "../queries/ServiceTag.ts";
import { StoredTag } from "../queries/StoredTag.ts";

// Has every query of what is stored, and of the service itself, ask again.
// A page runs it when the service's tasks change, which is when either may
// have.
export class RefreshStored extends Command.Service<RefreshStored>()(
  "web/RefreshStored",
  { invalidates: () => [StoredTag, ServiceTag], success: Schema.Void }
) {
  static readonly layer = this.toLayer(Effect.succeed(() => Effect.void));
}
