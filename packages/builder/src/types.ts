/** Files by path, relative to a project root, with forward slashes. */
export type FileMap = Record<string, string | Uint8Array>;

export interface ForgeFile {
  formatVersion: 1;
  /** Folder and file name. */
  name: string;
  displayName: string;
  guid: string;
  version: string;
  description?: string;
  /** pbiviz refuses to package without one. */
  supportUrl: string;
  author: { name: string; email: string };
}

export type Log = (line: string) => void;

/** Turns a generated project into a .pbiviz. Behind an interface so a browser or a service can do it later. */
export interface Packager { package(files: FileMap, log: Log): Promise<Uint8Array> }

export class BuildError extends Error {
  readonly gate: string;
  readonly output?: string;
  constructor(gate: string, message: string, output?: string) {
    super(message);
    this.name = 'BuildError';
    this.gate = gate;
    this.output = output;
  }
}
