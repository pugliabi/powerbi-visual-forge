import { fileURLToPath } from 'node:url';

/** The pbiviz project every visual starts from. Generated files are laid over it. */
export const projectDir = fileURLToPath(new URL('../project/', import.meta.url));
/** Where bundling resolves the kernel and D3 from. */
export const resolveDir = fileURLToPath(new URL('.', import.meta.url));
export const kernelModule = '@visual-forge/kernel';
