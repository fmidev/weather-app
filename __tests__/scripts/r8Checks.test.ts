import { collectJniClasses, verifyBuildConfig, verifyJniClasses } from '../../scripts/r8Checks';

const descriptor = 'com.example.NativeBridge';
const unchangedMapping = `${descriptor} -> ${descriptor}:\n    void callback() -> callback`;

test('discovers JNI descriptors in newly generated source, including nested classes', () => {
  expect(collectJniClasses(`
    static constexpr auto kJavaDescriptor = "Lcom/example/NativeBridge;";
    static constexpr auto kJavaDescriptor = "Lcom/example/NewBridge$Callback;";
    const char* unrelated = "Lcom/example/NotAClassDescriptor;";
  `)).toEqual([descriptor, 'com.example.NewBridge$Callback']);
});

test('accepts a kept class with the original name even if unused members were removed', () => {
  expect(verifyJniClasses(
    [descriptor], unchangedMapping, `${descriptor}:\n    void unused()`, descriptor
  )).toEqual([]);
});

test.each([
  { mapping: '', usage: '', seeds: descriptor, reason: 'missing from mapping.txt' },
  { mapping: unchangedMapping, usage: descriptor, seeds: descriptor, reason: 'removed by R8' },
  { mapping: `${descriptor} -> a.b:`, usage: '', seeds: descriptor, reason: 'renamed to a.b' },
  { mapping: unchangedMapping, usage: '', seeds: `${descriptor}: void callback()`, reason: 'missing from seeds.txt' },
])('rejects a JNI class with $reason', ({ mapping, usage, seeds, reason }) => {
  expect(verifyJniClasses([descriptor], mapping, usage, seeds)).toEqual([
    expect.stringContaining(`${descriptor}: ${reason}`),
  ]);
});

test('fails instead of passing when the source scanner finds no descriptors', () => {
  expect(() => verifyJniClasses([], '', '', '')).toThrow('No JNI class descriptors found');
});

const configClass = 'com.example.BuildConfig';
const configSource = `package com.example;
public final class BuildConfig {
  public static final boolean DEBUG = false;
  public static final String UNIT_TEMPERATURE = "1";
}`;
const configMapping = `${configClass} -> ${configClass}:
    boolean DEBUG -> DEBUG
    java.lang.String UNIT_TEMPERATURE -> UNIT_TEMPERATURE`;
const configSeeds = `${configClass}\n${configClass}: boolean DEBUG\n${configClass}: java.lang.String UNIT_TEMPERATURE`;

test('preserves the generated BuildConfig class and fields accessed by reflection', () => {
  expect(verifyBuildConfig(configSource, configMapping, '', configSeeds)).toEqual([]);
});

test('detects a removed BuildConfig class', () => {
  expect(verifyBuildConfig(configSource, '', configClass, '')).toEqual([
    `${configClass}: removed by R8`,
  ]);
});

test('accepts kept fields omitted from the R8 mapping', () => {
  expect(verifyBuildConfig(configSource, `${configClass} -> ${configClass}:`, '', configSeeds)).toEqual([]);
});

test('detects a reflected field listed as removed in the usage report', () => {
  const usage = `${configClass}:\n    public static final java.lang.String UNIT_TEMPERATURE`;
  expect(verifyBuildConfig(configSource, configMapping, usage, configSeeds)).toEqual([
    `${configClass}.UNIT_TEMPERATURE: removed by R8`,
  ]);
});

test('detects a renamed reflected field', () => {
  expect(verifyBuildConfig(configSource, configMapping.replace('UNIT_TEMPERATURE -> UNIT_TEMPERATURE', 'UNIT_TEMPERATURE -> a'), '', configSeeds)).toEqual([
    `${configClass}.UNIT_TEMPERATURE: renamed to a`,
  ]);
});

test('detects a reflected field without a keep rule', () => {
  expect(verifyBuildConfig(configSource, configMapping, '', configSeeds.replace(`${configClass}: java.lang.String UNIT_TEMPERATURE`, ''))).toEqual([
    `${configClass}.UNIT_TEMPERATURE: missing from seeds.txt (no field keep rule)`,
  ]);
});
