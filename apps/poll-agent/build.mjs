import { build } from 'esbuild'

await build({
  entryPoints: ['src/agent.ts'],
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  outfile: 'dist/lanloft-poll-agent.mjs',
  // GameDig and its dependencies are CommonJS and require Node's builtins, which an ES module has no require for
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
})
