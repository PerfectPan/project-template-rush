// The repository root is not a Rush project and has no node_modules/, so the shared
// Knip policy is imported from scripts/node_modules (where the knip and jscpd binaries
// and scripts also live).
import { knip } from "./scripts/node_modules/@perfectpan/lint-config/knip.js";

const config = {
  ...knip,
  // Rush manages common/scripts/* bootstrap files outside any project.
  ignore: ["common/**"],
  // repo-scripts is private development automation and ships nothing, so the production
  // analysis (`knip --production`) skips it while the default run checks it in full.
  ignoreWorkspaces: ["scripts!"],
  workspaces: {
    ".": {
      // Root package.json is not a Rush project and declares no dependencies, while this
      // file imports the shared preset from scripts/node_modules.
      ignoreDependencies: ["@perfectpan/lint-config"]
    },
    "packages/*": {},
    scripts: {}
  }
};

export default config;
