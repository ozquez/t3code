/**
 * Sidebar folders inside a project, stored as thread tags (`folder:<name>`).
 * A thread sits in at most one folder; a folder exists while a thread holds its tag.
 */

const THREAD_FOLDER_TAG_PREFIX = "folder:";

/** Thread tags hold at most 64 characters, prefix included. */
export const MAX_THREAD_FOLDER_NAME_LENGTH = 64 - THREAD_FOLDER_TAG_PREFIX.length;

type TaggedThread = { readonly tags?: ReadonlyArray<string> | null | undefined };

export interface ThreadFolderTagChange {
  readonly tag: string;
  readonly tagged: boolean;
}

export function threadFolderTag(name: string): string {
  return `${THREAD_FOLDER_TAG_PREFIX}${name}`;
}

/** Trims and collapses whitespace; null when the name is empty, multi-line or too long. */
export function normalizeThreadFolderName(input: string): string | null {
  const name = input.replace(/\s+/gu, " ").trim();
  if (name.length === 0 || name.length > MAX_THREAD_FOLDER_NAME_LENGTH) return null;
  if (/[\p{Cc}]/u.test(name)) return null;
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

export function threadFolderName(tags: ReadonlyArray<string> | null | undefined): string | null {
  return folderNamesOf(tags).find((name) => name.length > 0) ?? null;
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

/** Folders sorted by name; threads keep their input order inside a folder and among the loose ones. */
export function groupThreadsByFolder<T extends TaggedThread>(
  threads: ReadonlyArray<T>,
): { folders: Array<{ name: string; threads: T[] }>; loose: T[] } {
  const byName = new Map<string, T[]>();
  const loose: T[] = [];
  for (const thread of threads) {
    const name = threadFolderName(thread.tags);
    if (name === null) {
      loose.push(thread);
      continue;
    }
    const members = byName.get(name);
    if (members) members.push(thread);
    else byName.set(name, [thread]);
  }
  if (byName.size === 0) return { folders: [], loose: [...threads] };
  const folders = [...byName.keys()]
    .sort(compareFolderNames)
    .map((name) => ({ name, threads: byName.get(name)! }));
  return { folders, loose };
}

export function threadFolderNames(threads: ReadonlyArray<TaggedThread>): string[] {
  const names = new Set<string>();
  for (const thread of threads) {
    const name = threadFolderName(thread.tags);
    if (name !== null) names.add(name);
  }
  return [...names].sort(compareFolderNames);
}
