import * as ResultKind from "@module-viewer/domain/ResultKind";
import { Schema } from "effect";

// What a tree of files holds for coding agents to read: the instruction files
// they load by name, the files those import, and skills. Every path is
// relative to the root of the tree, with `/` separators, and every size is in
// bytes. Which agent loads what, and when, is left to whoever reads this.

// What a reference leads to: a file, or a directory with the files under it.
export const Target = Schema.Struct({
  bytes: Schema.Int,
  directory: Schema.Boolean,
  files: Schema.Int,
  path: Schema.String,
});

// A path named in a document. An `import` (`@docs/rules.md`) is loaded with
// the document that names it. A `mention` (a path in code or a link) is only
// pointed at. A mention that leads nowhere is not kept, since most code in
// prose is not a path; an import that leads nowhere is.
export const Reference = Schema.Struct({
  kind: Schema.Literals(["import", "mention"]),
  target: Schema.OptionFromNullOr(Target),
  written: Schema.String,
});

export const Document = Schema.Struct({
  bytes: Schema.Int,
  path: Schema.String,
  references: Schema.Array(Reference),
});

export const SkillFile = Schema.Struct({
  bytes: Schema.Int,
  path: Schema.String,
});

// A directory with a SKILL.md, in a directory of skills such as
// `.agents/skills`.
export const Skill = Schema.Struct({
  description: Schema.OptionFromNullOr(Schema.String),
  directory: Schema.String,
  // Every file under the directory, SKILL.md included.
  files: Schema.Array(SkillFile),
  // The whole block at the top of SKILL.md, its `---` lines included, or 0.
  frontmatterBytes: Schema.Int,
  // From the frontmatter, or else the directory's name.
  name: Schema.String,
  // What SKILL.md names.
  references: Schema.Array(Reference),
});

// A symbolic link among the instruction files or the skills, such as
// `.claude/skills` to `../.agents/skills`.
export const Link = Schema.Struct({
  path: Schema.String,
  // The path it leads to, or none when that is outside the tree.
  resolved: Schema.OptionFromNullOr(Schema.String),
  // As the link holds it.
  target: Schema.String,
});

export const AgentDocs = Schema.Struct({
  // Files loaded with an instruction file by `@` import, at any depth, that
  // are not instruction files themselves.
  imported: Schema.Array(Document),
  links: Schema.Array(Link),
  // `llms.txt` and `llms-full.txt`, which are written for agents but which
  // no agent loads by itself.
  llms: Schema.Array(Document),
  // Instruction files by name, at any depth: AGENTS.md, CLAUDE.md and their
  // variants.
  memory: Schema.Array(Document),
  skills: Schema.Array(Skill),
});

export const kind = ResultKind.make({
  id: "agent-docs",
  schema: AgentDocs,
  version: 1,
});
