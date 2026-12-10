// The exe renamer (src/brand/exe.ts), the .ico writer and the shipped icons.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as PE from 'pe-library';
import * as ResEdit from 'resedit';
import { brandExe, readExe } from '../../src/brand/exe.ts';
import { ICO_SIZES, icoFromImage, icoFromPngs, icoSizes } from '../../src/main/ico.ts';

const root = process.env.CLAUDIA_ROOT!;
const icons = path.join(root, 'assets', 'brand', 'icons');

/** A tiny exe shaped like electron.exe: version info that says Electron, a 2-size icon. */
function fakeElectronExe(): Uint8Array {
  const exe = PE.NtExecutable.createEmpty(false, false);
  const res = PE.NtExecutableResource.from(exe);
  const vi = ResEdit.Resource.VersionInfo.createEmpty();
  vi.lang = 1033;
  vi.setStringValues(
    { lang: 1033, codepage: 1200 },
    { CompanyName: 'GitHub, Inc.', FileDescription: 'Electron', ProductName: 'Electron', OriginalFilename: 'electron.exe', FileVersion: '45.6.1' },
  );
  vi.outputToResourceEntries(res.entries);
  const ico = ResEdit.Data.IconFile.from(icoFromPngs([16, 32].map((size) => ({ size, png: onePixelPng() }))));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map((i) => i.data));
  res.outputResource(exe);
  return new Uint8Array(exe.generate());
}

function onePixelPng(): Uint8Array {
  return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
}

test('brandExe renames an Electron-shaped exe and swaps its icon', () => {
  const before = fakeElectronExe();
  assert.equal(readExe(before).description, 'Electron');
  assert.deepEqual(readExe(before).iconSizes, [16, 32]);
  const ico = fs.readFileSync(path.join(icons, 'claudia.ico'));
  const after = new Uint8Array(brandExe(before, ico, { name: 'Claudia', fileName: 'Claudia.exe' }));
  const info = readExe(after);
  assert.equal(info.description, 'Claudia');
  assert.equal(info.product, 'Claudia');
  assert.deepEqual(info.iconSizes, [...ICO_SIZES]);
  // Everything else in the version info is kept.
  const vi = ResEdit.Resource.VersionInfo.fromEntries(PE.NtExecutableResource.from(PE.NtExecutable.from(after)).entries)[0]!;
  const strings = vi.getStringValues({ lang: 1033, codepage: 1200 });
  assert.equal(strings.CompanyName, 'GitHub, Inc.');
  assert.equal(strings.FileVersion, '45.6.1');
  assert.equal(strings.OriginalFilename, 'Claudia.exe');
});

test('brandExe without an icon only renames', () => {
  const info = readExe(new Uint8Array(brandExe(fakeElectronExe(), null, { name: 'Claudia', fileName: 'Claudia.exe' })));
  assert.equal(info.description, 'Claudia');
  assert.deepEqual(info.iconSizes, [16, 32]);
});

test('icoFromPngs writes an .ico that icoSizes and resedit both read', () => {
  const ico = icoFromPngs([256, 16, 48].map((size) => ({ size, png: onePixelPng() })));
  assert.deepEqual(icoSizes(ico), [16, 48, 256]);
  assert.equal(ResEdit.Data.IconFile.from(ico).icons.length, 3);
  assert.equal(icoSizes(Buffer.from('not an icon')), null);
});

test('icoFromImage asks for every size, square', () => {
  const asked: string[] = [];
  const fake = {
    getSize: () => ({ width: 512, height: 512 }),
    resize: (o: { width: number; height: number }) => {
      asked.push(`${o.width}x${o.height}`);
      return { toPNG: () => onePixelPng() };
    },
  };
  assert.deepEqual(icoSizes(icoFromImage(fake)), [...ICO_SIZES]);
  assert.deepEqual(asked, ICO_SIZES.map((s) => `${s}x${s}`));
});

test('every built-in icon has an .ico with all sizes and a png', () => {
  const list = JSON.parse(fs.readFileSync(path.join(icons, 'icons.json'), 'utf8')) as { id: string; label: string }[];
  assert.equal(list[0]?.id, 'claudia', 'the default comes first');
  for (const { id, label } of list) {
    assert.ok(label, `${id} has a label`);
    assert.deepEqual(icoSizes(fs.readFileSync(path.join(icons, `${id}.ico`))), [...ICO_SIZES], `${id}.ico`);
    assert.ok(fs.statSync(path.join(icons, `${id}.png`)).size > 1000, `${id}.png`);
  }
});
