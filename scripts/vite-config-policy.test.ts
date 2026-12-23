import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { fmt, lint } from "@perfectpan/lint-config/vite-plus";
import { describe, expect, it } from "vite-plus/test";

import { readProjects, repoRoot } from "./lib/workspace.ts";

// Snapshot the shared preset before dynamically importing any project vite.config.*, so a config
// that mutates the imported object cannot shift its own baseline.
const baselineFmt = structuredClone(fmt);
const baselineLint = structuredClone(lint);

const VITE_CONFIG_FILE = /^vite\.config\.(ts|mts|cts|js|mjs|cjs)$/;

interface LoadedViteConfig {
  fmt?: unknown;
  lint?: unknown;
}

function expectedIgnorePatterns(projectFolder: string): string[] {
  if (projectFolder.startsWith("packages/")) {
    return ["dist/**"];
  }
  if (projectFolder === "scripts") {
    return ["node_modules/**"];
  }
  throw new Error(`No expected lint.ignorePatterns policy defined for project folder "${projectFolder}"`);
}

function findViteConfig(projectDir: string, projectFolder: string): string {
  const matches = readdirSync(projectDir).filter((entry) => VITE_CONFIG_FILE.test(entry));
  expect(matches, `${projectFolder} must define exactly one vite.config.{ts,mts,cts,js,mjs,cjs}`).toHaveLength(1);
  return join(projectDir, matches[0]!);
}

// pnpm assigns separate virtual-store directories when peer-dependency sets differ across projects,
// so jsPlugins resolves to each project's own copy of @perfectpan/lint-config. Snapshot each copy's
// resolved jsPlugins before importing any project vite.config.*.
async function snapshotProjectLintBaseline(projectDir: string): Promise<typeof lint> {
  const requireFromProject = createRequire(join(projectDir, "package.json"));
  const modulePath = requireFromProject.resolve("@perfectpan/lint-config/vite-plus");
  const mod = (await import(pathToFileURL(modulePath).href)) as { lint: typeof lint };
  return structuredClone(mod.lint);
}

describe("project vite.config policy", () => {
  it("keeps every Rush project aligned with the shared @perfectpan/lint-config/vite-plus preset", async () => {
    const root = repoRoot();
    const projects = readProjects(root);
    expect(projects.length).toBeGreaterThan(0);

    const targets = await Promise.all(
      projects.map(async (project) => {
        const projectDir = join(root, project.projectFolder);
        return {
          project,
          configPath: findViteConfig(projectDir, project.projectFolder),
          projectBaselineLint: await snapshotProjectLintBaseline(projectDir)
        };
      })
    );

    for (const { project, configPath, projectBaselineLint } of targets) {
      const label = project.projectFolder;
      const loaded = (await import(pathToFileURL(configPath).href)) as { default?: LoadedViteConfig };
      const config = loaded.default;
      expect(config, `${label} must export a default config object`).toBeDefined();
      expect(config?.fmt, `${label} fmt`).toStrictEqual(baselineFmt);
      expect(config?.lint, `${label} lint`).toStrictEqual({
        ...baselineLint,
        jsPlugins: projectBaselineLint.jsPlugins,
        ignorePatterns: expectedIgnorePatterns(project.projectFolder)
      });
    }
  });
});
