#!/usr/bin/env node
// Checks what only shows up in the built package, never when running from source:
//  - every package the published types import is one a consumer gets (a dependency, with its @types if it ships none);
//  - the bundler kept class names: it renames classes that refer to themselves, and errors serialise by class name.
// Run after `pnpm build`; CI runs it before every publish.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DIST = 'dist';
const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"./][^'"]*)['"]/g;
const CLASS_NAMES = ['Error', 'ApiError', 'ValidationError', 'CancellationToken', 'Records', 'DoubleMap', 'Logger'];

const readJson = filePath => JSON.parse(readFileSync(filePath, 'utf8'));
const toPackageName = specifier => specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');

function shipsOwnTypes(packageName) {
  const folder = path.join('node_modules', packageName);
  const { types, typings, exports } = readJson(path.join(folder, 'package.json'));
  return types != null || typings != null || JSON.stringify(exports ?? {}).includes('"types"') || existsSync(path.join(folder, 'index.d.ts'));
}

const { dependencies = {} } = readJson('package.json');
const importedByTypes = [...new Set(readdirSync(DIST)
  .filter(fileName => fileName.endsWith('.d.mts'))
  .flatMap(fileName => [...readFileSync(path.join(DIST, fileName), 'utf8').matchAll(IMPORT_SPECIFIER)].map(([, specifier]) => toPackageName(specifier))))];
if (importedByTypes.length === 0) throw new Error(`No imports found in ${DIST}/*.d.mts: build the package with its types first.`);

const missing = importedByTypes
  .flatMap(packageName => [packageName, ...(shipsOwnTypes(packageName) ? [] : [`@types/${packageName}`])])
  .filter(packageName => dependencies[packageName] == null);

const built = await import(pathToFileURL(path.resolve(DIST, 'index.mjs')).href);
const renamed = CLASS_NAMES.filter(className => built[className].name !== className).map(className => `${className} is named ${built[className].name}`);

const problems = [
  ...(missing.length > 0 ? [`The published types need these in "dependencies": ${missing.sort().join(', ')}.`] : []),
  ...(renamed.length > 0 ? [`The build renamed classes (keep "keepNames" on in tsup.config.ts): ${renamed.join('; ')}.`] : []),
];

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`The built package is sound: ${importedByTypes.length} packages imported by its types are all dependencies, and class names are kept.`);
