import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

const vendoredBySkillsCli = [
  ".agents/skills/**",
  ".claude/skills/**",
  "skills-lock.json",
];

export default defineConfig({
  ...ultracite,
  ignorePatterns: [...(ultracite.ignorePatterns ?? []), ...vendoredBySkillsCli],
});
