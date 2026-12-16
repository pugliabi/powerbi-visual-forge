import { kernelModule, resolveDir } from '@visual-forge/visual-template';
import { build, type BuildOptions, type Plugin } from 'esbuild';

const base: BuildOptions = { bundle: true, write: false, platform: 'browser', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'silent' };

let kernel: Promise<string> | undefined;

/** The kernel as one ES module. Same source as the preview. */
export function bundleKernel(): Promise<string> {
  kernel ??= build({
    ...base, format: 'esm',
    stdin: { contents: `export { render, resetSelection, destroy } from '${kernelModule}';`, resolveDir, loader: 'ts' },
  }).then(out => out.outputFiles![0]!.text);
  kernel.catch(() => { kernel = undefined; });
  return kernel;
}

/**
 * Region modules as one script. `esm` default-exports a map from path to module.
 * `iife` sets `self.__vfRegions`, for the preview frame.
 */
export async function bundleRegions(sources: Record<string, string>, format: 'esm' | 'iife'): Promise<string> {
  const paths = Object.keys(sources);
  const map = `{ ${paths.map((p, i) => `${JSON.stringify(p)}: m${i}`).join(', ')} }`;
  const entry = [...paths.map((p, i) => `import * as m${i} from ${JSON.stringify(`vf:${p}`)};`), format === 'esm' ? `export default ${map};` : `self.__vfRegions = ${map};`].join('\n');
  const virtual: Plugin = {
    name: 'regions',
    setup(b) {
      b.onResolve({ filter: /^vf:/ }, a => ({ path: a.path.slice(3), namespace: 'vf' }));
      b.onLoad({ filter: /.*/, namespace: 'vf' }, a => ({ contents: sources[a.path]!, loader: 'ts', resolveDir }));
    },
  };
  const out = await build({ ...base, format, stdin: { contents: entry, resolveDir, loader: 'ts' }, plugins: [virtual] });
  return out.outputFiles![0]!.text;
}
