/**
 * Sidebar folders inside a project, stored as thread tags (`folder:<path>`). A path joins
 * folder names with `/`, so `folder:Data/Ingest` is the Ingest subfolder of Data.
 * A thread sits in at most one folder; a folder exists while a thread in it or in one of
 * its subfolders holds the tag.
 */

const THREAD_FOLDER_TAG_PREFIX = "folder:";
const THREAD_FOLDER_PATH_SEPARATOR = "/";

/** Thread tags hold at most 64 characters, prefix included, so this bounds the whole path. */
export const MAX_THREAD_FOLDER_NAME_LENGTH = 64 - THREAD_FOLDER_TAG_PREFIX.length;

type TaggedThread = { readonly tags?: ReadonlyArray<string> | null | undefined };

export interface ThreadFolderTagChange {
  readonly tag: string;
  readonly tagged: boolean;
}

export function threadFolderTag(path: string): string {
  return `${THREAD_FOLDER_TAG_PREFIX}${path}`;
}

export function threadFolderSegments(path: string): string[] {
  return path.split(THREAD_FOLDER_PATH_SEPARATOR).filter((segment) => segment.length > 0);
}

export function joinThreadFolderPath(parent: string | null, name: string): string {
  return parent === null ? name : `${parent}${THREAD_FOLDER_PATH_SEPARATOR}${name}`;
}

/** The folder holding `path`, or null for a top-level folder. */
export function threadFolderParent(path: string): string | null {
  const segments = threadFolderSegments(path);
  return segments.length > 1 ? segments.slice(0, -1).join(THREAD_FOLDER_PATH_SEPARATOR) : null;
}

/** How a path reads in menus: `Data / Ingest`. */
export function threadFolderLabel(path: string): string {
  return threadFolderSegments(path).join(` ${THREAD_FOLDER_PATH_SEPARATOR} `);
}

/** Whether `path` is `folder` itself or one of its subfolders. */
export function isWithinThreadFolder(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}${THREAD_FOLDER_PATH_SEPARATOR}`);
}

/**
 * Longest name that fits under `parent` while keeping `reservedLength` more characters
 * (the subfolder paths a renamed folder carries) inside the tag limit.
 */
export function threadFolderNameMaxLength(parent: string | null = null, reservedLength = 0) {
  const prefixLength = parent === null ? 0 : parent.length + THREAD_FOLDER_PATH_SEPARATOR.length;
  return Math.max(0, MAX_THREAD_FOLDER_NAME_LENGTH - prefixLength - reservedLength);
}

/**
 * Trims and collapses whitespace; null when the name is empty, multi-line, holds a `/`,
 * or would not fit under `parent` (see `threadFolderNameMaxLength`).
 */
export function normalizeThreadFolderName(
  input: string,
  parent: string | null = null,
  reservedLength = 0,
): string | null {
  const name = input.replace(/\s+/gu, " ").trim();
  if (name.length === 0 || name.length > threadFolderNameMaxLength(parent, reservedLength)) {
    return null;
  }
  if (/[\p{Cc}]/u.test(name) || name.includes(THREAD_FOLDER_PATH_SEPARATOR)) return null;
  return name;
}

function folderNamesOf(tags: ReadonlyArray<string> | null | undefined): string[] {
  const names: string[] = [];
  for (const tag of tags ?? []) {
    if (!tag.startsWith(THREAD_FOLDER_TAG_PREFIX)) continue;
    names.push(tag.slice(THREAD_FOLDER_TAG_PREFIX.length));
  }
  return names;
}

/** The thread's folder path, without empty segments; null when it is in no folder. */
export function threadFolderName(tags: ReadonlyArray<string> | null | undefined): string | null {
  for (const name of folderNamesOf(tags)) {
    const segments = threadFolderSegments(name);
    if (segments.length > 0) return segments.join(THREAD_FOLDER_PATH_SEPARATOR);
  }
  return null;
}

/** Tag changes that leave the thread in `target`, or in no folder when `target` is null. */
export function planThreadFolderMove(
  tags: ReadonlyArray<string> | null | undefined,
  target: string | null,
): ThreadFolderTagChange[] {
  const current = folderNamesOf(tags);
  const changes: ThreadFolderTagChange[] = current
    .filter((name) => name !== target)
    .map((name) => ({ tag: threadFolderTag(name), tagged: false }));
  if (target !== null && !current.includes(target)) {
    changes.push({ tag: threadFolderTag(target), tagged: true });
  }
  return changes;
}

const compareFolderNames = (left: string, right: string) =>
  left.localeCompare(right, undefined, { sensitivity: "base" }) ||
  (left < right ? -1 : left > right ? 1 : 0);

/** Compares paths segment by segment, so a folder sorts right before its subfolders. */
const compareFolderPaths = (left: string, right: string) => {
  const leftSegments = threadFolderSegments(left);
  const rightSegments = threadFolderSegments(right);
  for (let index = 0; index < Math.min(leftSegments.length, rightSegments.length); index += 1) {
    const order = compareFolderNames(leftSegments[index]!, rightSegments[index]!);
    if (order !== 0) return order;
  }
  return leftSegments.length - rightSegments.length;
};

export interface ThreadFolderNode<T> {
  readonly path: string;
  /** The last path segment. */
  readonly name: string;
  /** 0 for a top-level folder. */
  readonly depth: number;
  /** The folder's own threads, not its subfolders'. */
  readonly threads: T[];
  readonly folders: ThreadFolderNode<T>[];
}

/**
 * The folder tree of `threads`: folders and subfolders sorted by name, each listing its own
 * threads in input order (or as `sortMembers` arranges them), and the loose threads in input order.
 */
export function buildThreadFolderTree<T extends TaggedThread>(
  threads: ReadonlyArray<T>,
  sortMembers?: (threads: ReadonlyArray<T>) => T[],
): { folders: ThreadFolderNode<T>[]; loose: T[] } {
  const roots: ThreadFolderNode<T>[] = [];
  const byPath = new Map<string, ThreadFolderNode<T>>();
  const nodeOf = (path: string): ThreadFolderNode<T> => {
    const existing = byPath.get(path);
    if (existing) return existing;
    const segments = threadFolderSegments(path);
    const parent = threadFolderParent(path);
    const node: ThreadFolderNode<T> = {
      path,
      name: segments.at(-1)!,
      depth: segments.length - 1,
      threads: [],
      folders: [],
    };
    byPath.set(path, node);
    (parent === null ? roots : nodeOf(parent).folders).push(node);
    return node;
  };
  const loose: T[] = [];
  for (const thread of threads) {
    const path = threadFolderName(thread.tags);
    if (path === null) loose.push(thread);
    else nodeOf(path).threads.push(thread);
  }
  if (byPath.size === 0) return { folders: [], loose: [...threads] };
  const finish = (nodes: ThreadFolderNode<T>[]): ThreadFolderNode<T>[] =>
    [...nodes]
      .sort((left, right) => compareFolderNames(left.name, right.name))
      .map((node) => ({
        ...node,
        threads: sortMembers && node.threads.length > 1 ? sortMembers(node.threads) : node.threads,
        folders: finish(node.folders),
      }));
  return { folders: finish(roots), loose };
}

export type ThreadFolderRow<T> =
  | {
      readonly kind: "folder";
      readonly path: string;
      readonly name: string;
      readonly depth: number;
      readonly collapsed: boolean;
      /** Threads in the folder and all its subfolders. */
      readonly threadCount: number;
    }
  | {
      readonly kind: "thread";
      readonly thread: T;
      /** The thread's indent: one past the folder row it shows under. */
      readonly depth: number;
      /** The folder row it shows under. */
      readonly folder: string;
    };

function subtreeThreads<T>(node: ThreadFolderNode<T>): T[] {
  return [...node.folders.flatMap(subtreeThreads), ...node.threads];
}

/**
 * Sidebar rows of a folder tree: each folder, then its subfolders, then its own threads.
 * A collapsed folder hides its subtree except the threads `keepWhenCollapsed` keeps.
 */
export function flattenThreadFolderTree<T>(
  folders: ReadonlyArray<ThreadFolderNode<T>>,
  options: {
    readonly isCollapsed: (path: string) => boolean;
    readonly keepWhenCollapsed: (thread: T) => boolean;
  },
): ThreadFolderRow<T>[] {
  const rows: ThreadFolderRow<T>[] = [];
  const visit = (node: ThreadFolderNode<T>) => {
    const collapsed = options.isCollapsed(node.path);
    const all = subtreeThreads(node);
    rows.push({
      kind: "folder",
      path: node.path,
      name: node.name,
      depth: node.depth,
      collapsed,
      threadCount: all.length,
    });
    const threadRow = (thread: T): ThreadFolderRow<T> => ({
      kind: "thread",
      thread,
      depth: node.depth + 1,
      folder: node.path,
    });
    if (collapsed) {
      rows.push(...all.filter(options.keepWhenCollapsed).map(threadRow));
      return;
    }
    for (const child of node.folders) visit(child);
    rows.push(...node.threads.map(threadRow));
  };
  for (const node of folders) visit(node);
  return rows;
}

/** Every folder path of `threads`, parents included, each parent right before its subfolders. */
export function threadFolderNames(threads: ReadonlyArray<TaggedThread>): string[] {
  const paths = new Set<string>();
  for (const thread of threads) {
    let path = threadFolderName(thread.tags);
    while (path !== null && !paths.has(path)) {
      paths.add(path);
      path = threadFolderParent(path);
    }
  }
  return [...paths].sort(compareFolderPaths);
}

/**
 * Moves that put `from` at `to` (null: out of folders) for its threads and every subfolder's,
 * grouped by target folder. Renaming passes the new path; ungrouping passes the parent, which
 * then adopts the subfolders. Null when a resulting path would not fit in a thread tag.
 */
export function planThreadFolderRebase<T extends TaggedThread>(
  threads: ReadonlyArray<T>,
  from: string,
  to: string | null,
): Array<{ folder: string | null; threads: T[] }> | null {
  const moves = new Map<string | null, T[]>();
  for (const thread of threads) {
    const path = threadFolderName(thread.tags);
    if (path === null || !isWithinThreadFolder(path, from)) continue;
    const rest = path.slice(from.length + THREAD_FOLDER_PATH_SEPARATOR.length);
    const target = path === from ? to : joinThreadFolderPath(to, rest);
    if (target !== null && target.length > MAX_THREAD_FOLDER_NAME_LENGTH) return null;
    const members = moves.get(target);
    if (members) members.push(thread);
    else moves.set(target, [thread]);
  }
  return [...moves].map(([folder, members]) => ({ folder, threads: members }));
}

/** Characters the subfolders of `folder` add after its path, so a rename can keep them in limits. */
export function threadFolderSubtreeSuffixLength(
  threads: ReadonlyArray<TaggedThread>,
  folder: string,
): number {
  let longest = 0;
  for (const thread of threads) {
    const path = threadFolderName(thread.tags);
    if (path !== null && isWithinThreadFolder(path, folder)) {
      longest = Math.max(longest, path.length - folder.length);
    }
  }
  return longest;
}
