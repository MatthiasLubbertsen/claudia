// Reads and edits the name and icon baked into a Windows exe. Windows takes an app's
// name in Task Manager, the "open with" picker and the taskbar from the exe's version
// info, and its icon from the exe's first icon group. Claudia.exe is Electron's
// electron.exe, so without this Windows calls Claudia "Electron".
import * as PE from 'pe-library';
import * as ResEdit from 'resedit';

export interface ExeBranding {
  /** FileDescription and ProductName: what Windows shows as the app's name. */
  name: string;
  /** OriginalFilename, e.g. Claudia.exe. */
  fileName: string;
}

export interface ExeInfo {
  description: string;
  product: string;
  /** Pixel sizes in the exe's main icon. */
  iconSizes: number[];
}

type IconGroup = ReturnType<typeof ResEdit.Resource.IconGroupEntry.fromEntries>[number];

/** The icon Windows shows for an exe: named groups first (by name), then the lowest ID. */
function mainIconGroup(groups: IconGroup[]): IconGroup | undefined {
  return [...groups].sort((a, b) => {
    if (typeof a.id !== typeof b.id) return typeof a.id === 'string' ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  })[0];
}

function load(data: Uint8Array) {
  const exe = PE.NtExecutable.from(data, { ignoreCert: true });
  return { exe, res: PE.NtExecutableResource.from(exe) };
}

export function readExe(data: Uint8Array): ExeInfo {
  const { res } = load(data);
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const lang = vi?.getAllLanguagesForStringValues()[0];
  const strings = vi && lang ? vi.getStringValues(lang) : {};
  const group = mainIconGroup(ResEdit.Resource.IconGroupEntry.fromEntries(res.entries));
  return {
    description: strings.FileDescription ?? '',
    product: strings.ProductName ?? '',
    iconSizes: group ? group.icons.map((i) => i.width || 256) : [],
  };
}

/**
 * A copy of the exe with the given name and, if `ico` is given, that icon as its main
 * icon. Everything else (code, signature-less layout, other resources) is kept.
 */
export function brandExe(data: Uint8Array, ico: Uint8Array | null, brand: ExeBranding): ArrayBuffer {
  const { exe, res } = load(data);
  if (ico) {
    const icons = ResEdit.Data.IconFile.from(ico).icons;
    if (!icons.length) throw new Error('the icon file has no images');
    const group = mainIconGroup(ResEdit.Resource.IconGroupEntry.fromEntries(res.entries));
    if (!group) throw new Error('the exe has no icon to replace');
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      group.id,
      group.lang,
      icons.map((i) => i.data),
    );
  }
  const versions = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (!versions.length) throw new Error('the exe has no version info');
  for (const vi of versions) {
    for (const lang of vi.getAllLanguagesForStringValues()) {
      vi.setStringValues(lang, {
        FileDescription: brand.name,
        ProductName: brand.name,
        InternalName: brand.name,
        OriginalFilename: brand.fileName,
      });
    }
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  return exe.generate();
}
