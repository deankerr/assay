import { Query } from "effect/ui";

// The invalidation tag of every query that reads what is stored. A Command
// that stores or removes results invalidates it, and each such query on the
// page asks again.
export const StoredTag = Query.Tag("stored");
