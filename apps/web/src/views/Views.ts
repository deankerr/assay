import { Array, Match } from "effect";
import type { Html } from "effect/ui/html";

import * as AgentContext from "./AgentContext/AgentContext.ts";
import * as InstalledDocs from "./InstalledDocs/InstalledDocs.ts";
import * as LineCounts from "./LineCounts/LineCounts.ts";
import * as ModuleDependencies from "./ModuleDependencies/ModuleDependencies.ts";
import * as ModuleInterfaces from "./ModuleInterfaces/ModuleInterfaces.ts";

// Every view, in the order they are listed. A view is one module beside this
// one: it names the results it reads, derives what it shows from them and
// draws it. Adding one means adding it here, in both places.
export const kinds = [
  LineCounts.kind,
  ModuleDependencies.kind,
  ModuleInterfaces.kind,
  AgentContext.kind,
  InstalledDocs.kind,
] as const;

export const find = (id: string) =>
  Array.findFirst(kinds, (kind) => kind.id === id);

// A view that is listed and has no page does not compile.
export const Page = <M>(
  h: Html.H<M>,
  kind: (typeof kinds)[number],
  page: { readonly key: string; readonly props: { readonly project: string } }
) =>
  Match.value(kind.id).pipe(
    Match.when(LineCounts.kind.id, () => LineCounts.Page(h, page)),
    Match.when(ModuleDependencies.kind.id, () =>
      ModuleDependencies.Page(h, page)
    ),
    Match.when(ModuleInterfaces.kind.id, () => ModuleInterfaces.Page(h, page)),
    Match.when(AgentContext.kind.id, () => AgentContext.Page(h, page)),
    Match.when(InstalledDocs.kind.id, () => InstalledDocs.Page(h, page)),
    Match.exhaustive
  );
