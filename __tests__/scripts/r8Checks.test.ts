import { collectJniClasses, verifyJniClasses } from '../../scripts/r8Checks';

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
