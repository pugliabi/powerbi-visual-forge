import { ensureStudio } from '@visual-forge/server';

/** Once, before the test files run side by side and each try to build it. */
export const setup = () => ensureStudio(console.log);
