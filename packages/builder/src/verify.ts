import JSZip from 'jszip';
import { pluginName } from './generate.ts';
import { BuildError, type ForgeFile } from './types.ts';

interface PackageJson { visual: { guid: string; name: string; displayName: string }; resources: { resourceId: string; file: string }[] }

async function open(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file('package.json');
  if (!entry) throw new Error('package.json is missing');
  const meta = JSON.parse(await entry.async('string')) as PackageJson;
  const file = meta.resources?.[0]?.file;
  const resource = file ? zip.file(file) : null;
  if (!resource) throw new Error('the visual resource is missing');
  return { zip, meta, file: file!, text: await resource.async('string') };
}

/** Gate 8: the package opens and is the visual we meant to build. */
export async function verifyPackage(bytes: Uint8Array, forge: ForgeFile): Promise<void> {
  let pkg: Awaited<ReturnType<typeof open>>;
  try { pkg = await open(bytes); } catch (e) { throw new BuildError('verify', `The package does not open: ${(e as Error).message}`); }
  const inner = JSON.parse(pkg.text) as { visual: { guid: string; name: string }; content?: { js?: string } };
  for (const [where, v] of [['package.json', pkg.meta.visual], ['the visual resource', inner.visual]] as const) {
    if (v.guid !== forge.guid) throw new BuildError('verify', `The GUID in ${where} is "${v.guid}", expected "${forge.guid}".`);
    if (v.name !== pluginName(forge)) throw new BuildError('verify', `The name in ${where} is "${v.name}", expected "${pluginName(forge)}".`);
  }
  if (!inner.content?.js) throw new BuildError('verify', 'The package contains no code.');
}

/** The same build under the fixed test GUID. Only the GUID differs, so the test runs the code that ships. */
export async function slotPackage(bytes: Uint8Array, forge: ForgeFile, slotGuid: string): Promise<Uint8Array> {
  const { zip } = await open(bytes);
  const out = new JSZip();
  for (const entry of Object.values(zip.files)) {
    if (!entry.dir) out.file(entry.name.replaceAll(forge.guid, slotGuid), (await entry.async('string')).replaceAll(forge.guid, slotGuid));
  }
  return out.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
