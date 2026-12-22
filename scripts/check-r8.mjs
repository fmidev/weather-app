import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectJniClasses, verifyBuildConfig, verifyJniClasses } from './r8Checks.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const mappingDir = resolve(root, 'android/app/build/outputs/mapping/release');
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Fail if an installed, known JNI dependency changes its generated source layout.
const requiredLibraries = new Set(['react-native-nitro-geolocation']);
const libraries = new Map();

for (const name of Object.keys(packageJson.dependencies)) {
  const androidSources = join(root, 'node_modules', name, 'nitrogen/generated/android');
  if (!existsSync(androidSources)) {
    if (requiredLibraries.has(name)) {
      throw new Error(`Missing generated JNI sources for ${name}: ${androidSources}`);
    }
    continue;
  }

  const classes = new Set();
  for (const file of readdirSync(androidSources, { recursive: true })) {
    if (!/\.(?:cpp|cc|cxx|h|hpp)$/.test(file)) continue;
    for (const className of collectJniClasses(readFileSync(join(androidSources, file), 'utf8'))) {
      classes.add(className);
    }
  }
  if (classes.size === 0) throw new Error(`No JNI class descriptors found in ${name}`);
  libraries.set(name, classes);
}

if (libraries.size === 0) throw new Error('No installed Nitrogen libraries found');

const mapping = readFileSync(join(mappingDir, 'mapping.txt'), 'utf8');
const usage = readFileSync(join(mappingDir, 'usage.txt'), 'utf8');
const seeds = readFileSync(join(mappingDir, 'seeds.txt'), 'utf8');
let failures = 0;

for (const [library, classes] of libraries) {
  const errors = verifyJniClasses(classes, mapping, usage, seeds);
  if (errors.length) {
    console.error(`${library}: ${errors.length} of ${classes.size} JNI classes failed R8 checks`);
    errors.forEach((error) => console.error(`  ${error}`));
    failures += errors.length;
  } else {
    console.log(`${library}: all ${classes.size} JNI classes kept with original names`);
  }
}

const configDir = join(root, 'android/app/build/generated/source/buildConfig/release');
const configFiles = readdirSync(configDir, { recursive: true })
  .filter((file) => basename(file) === 'BuildConfig.java');
if (configFiles.length !== 1) throw new Error('Expected exactly one generated app BuildConfig.java');
const configErrors = verifyBuildConfig(
  readFileSync(join(configDir, configFiles[0]), 'utf8'), mapping, usage, seeds
);
if (configErrors.length) {
  configErrors.forEach((error) => console.error(`  ${error}`));
  failures += configErrors.length;
} else {
  console.log('react-native-config: BuildConfig and all generated fields kept with original names');
}

if (failures) process.exitCode = 1;
