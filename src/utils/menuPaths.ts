export function canonicalMenuPath(path: string): string {
  return path.split(/[?#]/, 1)[0] || path
}

export function collectCanonicalMenuPaths<T extends { path: string }>(
  groups: readonly { children: readonly T[] }[],
  predicate?: (item: T) => boolean,
): Set<string> {
  const paths = new Set<string>()
  for (const group of groups) {
    for (const item of group.children) {
      if (predicate && !predicate(item)) continue
      paths.add(canonicalMenuPath(item.path))
    }
  }
  return paths
}
