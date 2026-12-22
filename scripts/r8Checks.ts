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

export const verifyBuildConfig = (
  source: string,
  mapping: string,
  usage: string,
  seeds: string
): string[] => {
  const packageName = /^\s*package\s+([\w.]+);/m.exec(source)?.[1];
  const fields = Array.from(
    source.matchAll(/^\s*public static final \S+ ([\w$]+)\s*=/gm),
    ([, field]) => field
  );
  if (!packageName || fields.length === 0) {
    throw new Error('No generated BuildConfig package or fields found');
  }

  const className = `${packageName}.BuildConfig`;
  const errors = verifyJniClasses([className], mapping, usage, seeds);
  if (errors.length) return errors;

  const mappedFields = new Map<string, string>();
  let inBuildConfig = false;
  for (const line of mapping.split(/\r?\n/)) {
    const classMapping = /^(\S+) -> (\S+):$/.exec(line);
    if (classMapping) inBuildConfig = classMapping[1] === className;
    if (!inBuildConfig) continue;

    const field = /^\s+\S+ ([\w$]+) -> ([\w$]+)$/.exec(line);
    if (field) mappedFields.set(field[1], field[2]);
  }

  const keptFields = new Set<string>();
  for (const line of seeds.split(/\r?\n/)) {
    if (!line.startsWith(`${className}: `)) continue;
    const field = /: \S+ ([\w$]+)$/.exec(line);
    if (field) keptFields.add(field[1]);
  }

  const removedFields = new Set<string>();
  inBuildConfig = false;
  for (const line of usage.split(/\r?\n/)) {
    if (/^\S/.test(line)) inBuildConfig = line === `${className}:`;
    if (!inBuildConfig) continue;
    const field = /^\s+.*\s([\w$]+)$/.exec(line);
    if (field) removedFields.add(field[1]);
  }

  return fields.flatMap((field) => {
    const name = `${className}.${field}`;
    const target = mappedFields.get(field);
    if (removedFields.has(field)) return [`${name}: removed by R8`];
    // R8 can omit unchanged fields from the mapping, even when they are kept.
    if (target && target !== field) return [`${name}: renamed to ${target}`];
    if (!keptFields.has(field)) return [`${name}: missing from seeds.txt (no field keep rule)`];
    return [];
  });
};
