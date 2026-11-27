/**
 * With Sidebar folders on, a thread launched from another thread (`launchedFromThreadId`), or
 * forked from one, lists under that thread when both are listed in the same project folder.
 * Shared by the web sidebar and the mobile thread list.
 */

/** The id of the thread a thread nests under, if any: a fork's source, else its launcher. */
export function threadNestParentId<Id extends string>(thread: {
  readonly launchedFromThreadId?: Id | null | undefined;
  readonly lineage: {
    readonly parentThreadId: Id | null;
    readonly relationshipToParent: string | null;
  };
}): Id | null {
  if (thread.lineage.relationshipToParent === "fork") return thread.lineage.parentThreadId;
  return thread.launchedFromThreadId ?? null;
}

export interface ThreadNesting<T> {
  /** Threads with no listed parent, in input order. */
  readonly roots: T[];
  /** Listed children by their parent's key, in input order. */
  readonly childrenByKey: ReadonlyMap<string, T[]>;
}

/**
 * Nests `threads` under their listed parents. A thread whose parent is not among `threads`
 * stays a root, and so does one whose parents loop back to it.
 */
export function buildThreadNesting<T>(
  threads: ReadonlyArray<T>,
  keyOf: (thread: T) => string,
  parentKeyOf: (thread: T) => string | null,
): ThreadNesting<T> {
  const byKey = new Map(threads.map((thread) => [keyOf(thread), thread]));
  const listedParent = (thread: T) => {
    const parentKey = parentKeyOf(thread);
    return parentKey !== null && parentKey !== keyOf(thread) && byKey.has(parentKey)
      ? parentKey
      : null;
  };
  // A thread nests only when its chain of listed parents ends at a root.
  const reachesRoot = new Map<string, boolean>();
  const nests = (thread: T): boolean => {
    const seen = new Set<string>();
    let current: T | undefined = thread;
    while (current !== undefined) {
      const key = keyOf(current);
      const known = reachesRoot.get(key);
      if (known !== undefined) return known;
      if (seen.has(key)) break;
      seen.add(key);
      const parentKey = listedParent(current);
      if (parentKey === null) {
        for (const visited of seen) reachesRoot.set(visited, true);
        return true;
      }
      current = byKey.get(parentKey);
    }
    for (const visited of seen) reachesRoot.set(visited, false);
    return false;
  };
  const roots: T[] = [];
  const childrenByKey = new Map<string, T[]>();
  for (const thread of threads) {
    const parentKey = listedParent(thread);
    if (parentKey === null || !nests(thread)) {
      roots.push(thread);
      continue;
    }
    const siblings = childrenByKey.get(parentKey);
    if (siblings) siblings.push(thread);
    else childrenByKey.set(parentKey, [thread]);
  }
  return { roots, childrenByKey };
}

export interface NestedThreadRow<T> {
  readonly thread: T;
  /** The thread it lists under; null for the first row. */
  readonly parent: T | null;
  readonly depth: number;
  /** Threads nested under it at any depth. */
  readonly childCount: number;
  readonly collapsed: boolean;
}

/**
 * `thread` at `depth`, then its children one level deeper, recursively. A collapsed thread
 * hides them, except those `keepWhenCollapsed` keeps (listed right under it).
 */
export function flattenNestedThread<T>(
  thread: T,
  depth: number,
  nesting: ThreadNesting<T>,
  options: {
    readonly keyOf: (thread: T) => string;
    readonly isCollapsed: (key: string) => boolean;
    readonly keepWhenCollapsed: (thread: T) => boolean;
  },
): NestedThreadRow<T>[] {
  const descendants = (parent: T): T[] =>
    (nesting.childrenByKey.get(options.keyOf(parent)) ?? []).flatMap((child) => [
      child,
      ...descendants(child),
    ]);
  const all = descendants(thread);
  const key = options.keyOf(thread);
  const collapsed = all.length > 0 && options.isCollapsed(key);
  const row: NestedThreadRow<T> = {
    thread,
    parent: null,
    depth,
    childCount: all.length,
    collapsed,
  };
  if (collapsed) {
    return [
      row,
      ...all.filter(options.keepWhenCollapsed).map((kept) => ({
        thread: kept,
        parent: thread,
        depth: depth + 1,
        childCount: 0,
        collapsed: false,
      })),
    ];
  }
  return [
    row,
    ...(nesting.childrenByKey.get(key) ?? []).flatMap((child) =>
      flattenNestedThread(child, depth + 1, nesting, options).map((nested) =>
        nested.parent === null ? { ...nested, parent: thread } : nested,
      ),
    ),
  ];
}
