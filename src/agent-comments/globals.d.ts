// Build-time constants set in vite.config.ts (define).
declare const __AGENT_TOOLS__: boolean;
declare const __BUILD_SHA__: string;
declare const __BUILD_BRANCH__: string;
declare module "*/tools/stamp-source.mjs" {
  const plugin: (api: unknown) => unknown;
  export default plugin;
}
