export const collectJniClasses = (source: string): string[] =>
  Array.from(source.matchAll(/\bkJavaDescriptor\s*=\s*"L([\w/$]+);"/g), ([, descriptor]) =>
    descriptor.replace(/\//g, '.')
  );

export const verifyJniClasses = (
  classes: Iterable<string>,
  mapping: string,
  usage: string,
  seeds: string
): string[] => {
  const expected = new Set(classes);
  const mapped = new Map<string, string>();
  const removed = new Set<string>();
  const kept = new Set<string>();

  if (expected.size === 0) {
    throw new Error('No JNI class descriptors found');
  }

  // Class mappings have no leading whitespace, unlike member mappings.
  for (const line of mapping.split(/\r?\n/)) {
    const match = /^(\S+) -> (\S+):$/.exec(line);
    if (match && expected.has(match[1])) mapped.set(match[1], match[2]);
  }

  // A class followed by a colon in usage.txt lists removed members, not a removed class.
  for (const line of usage.split(/\r?\n/)) {
    if (expected.has(line)) removed.add(line);
  }

  for (const line of seeds.split(/\r?\n/)) {
    if (expected.has(line)) kept.add(line);
  }

  return [...expected].sort().flatMap((name) => {
    const target = mapped.get(name);
    if (removed.has(name)) return [`${name}: removed by R8`];
    if (!target) return [`${name}: missing from mapping.txt`];
    if (target !== name) return [`${name}: renamed to ${target}`];
    if (!kept.has(name)) return [`${name}: missing from seeds.txt (no class keep rule)`];
    return [];
  });
};
