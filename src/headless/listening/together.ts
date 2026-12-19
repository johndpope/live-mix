// What goes together, by the signs that each of some things has. Two that have
// one in common are of one kind, and so is a third one that has another sign in
// common with either.

/** Some things in groups: all that one sign after another leads to is in one. What has no sign is by itself. */
export function together<T>(all: readonly T[], signsOf: (its: T) => readonly string[]): T[][] {
  const withSign = new Map<string, T[]>()
  for (const each of all) {
    for (const sign of signsOf(each)) {
      const those = withSign.get(sign)
      if (those) those.push(each)
      else withSign.set(sign, [each])
    }
  }
  const met = new Set<T>()
  const meet = (some: readonly T[]): T[] => {
    const others = some.filter((each) => !met.has(each))
    for (const each of others) met.add(each)
    return others
  }
  const groups: T[][] = []
  for (const each of all) {
    const group = meet([each])
    // It grows while it is gone through, by what each of them has a sign in common with.
    for (const its of group) {
      for (const sign of signsOf(its)) {
        group.push(...meet(withSign.get(sign) ?? []))
        withSign.delete(sign)
      }
    }
    if (group.length > 0) groups.push(group)
  }
  return groups
}
