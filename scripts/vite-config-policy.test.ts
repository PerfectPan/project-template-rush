import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { checkViteConfigPolicy, type ViteConfigEntryPolicy } from "@perfectpan/lint-config/vite-config-policy";
import { lint } from "@perfectpan/lint-config/vite-plus";
import { resolveConfigFromFile } from "vite-plus";
import { describe, expect, it } from "vite-plus/test";

import { readProjects, repoRoot } from "./lib/workspace.ts";

// Snapshot the shared jsPlugins baseline before loading any project vite.config.*, so a config
// that mutates the imported object cannot shift its own baseline.
const baselineJsPlugins = structuredClone(lint.jsPlugins);

type ResolvedViteConfig = Awaited<ReturnType<typeof resolveConfigFromFile>>;

// pnpm assigns separate virtual-store directories when peer-dependency sets differ across projects,
// so each project's jsPlugins resolves to its own copy of @perfectpan/lint-config. Snapshot each
// copy before loading any vite.config.* so normalization only rewrites exact per-project matches.
async function snapshotProjectJsPlugins(projectDir: string): Promise<string[]> {
  const requireFromProject = createRequire(join(projectDir, "package.json"));
  const modulePath = requireFromProject.resolve("@perfectpan/lint-config/vite-plus");
  const mod = (await import(pathToFileURL(modulePath).href)) as { lint: typeof lint };
  return structuredClone(mod.lint.jsPlugins);
}

function normalizeProjectJsPlugins(
  config: ResolvedViteConfig,
  projectJsPlugins: string[] | undefined
): ResolvedViteConfig {
  const jsPlugins = config.lint?.jsPlugins;
  if (
    projectJsPlugins === undefined ||
    projectJsPlugins.length !== baselineJsPlugins.length ||
    !Array.isArray(jsPlugins)
  ) {
    return config;
  }
  const normalized = jsPlugins.map((entry, index) =>
    index < projectJsPlugins.length && isDeepStrictEqual(entry, projectJsPlugins[index])
      ? baselineJsPlugins[index]!
      : entry
  );
  return { ...config, lint: { ...config.lint, jsPlugins: normalized } };
}

describe("project vite.config policy", () => {
  it("keeps every Rush project aligned with the shared @perfectpan/lint-config policy", async () => {
    const root = repoRoot();
    const projects = readProjects(root);
    expect(projects.length).toBeGreaterThan(0);

    const configs: Record<string, ViteConfigEntryPolicy> = {};
    const projectJsPlugins = new Map<string, string[]>();

    for (const project of projects) {
      const rel = `${project.projectFolder}/vite.config.ts`;
      const projectDir = join(root, project.projectFolder);
      configs[rel] = { fmt: true, lint: true };
      projectJsPlugins.set(resolve(root, rel), await snapshotProjectJsPlugins(projectDir));
    }

    const { configs: checked, problems } = await checkViteConfigPolicy({
      root,
      configs,
      loadConfig: async (filePath) => {
        const config = await resolveConfigFromFile(filePath);
        return normalizeProjectJsPlugins(config, projectJsPlugins.get(resolve(filePath)));
      }
    });

    expect(problems).toStrictEqual([]);
    expect(checked).toEqual(expect.arrayContaining(Object.keys(configs)));
  });
});
