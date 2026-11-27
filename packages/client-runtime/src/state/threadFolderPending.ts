import { threadFolderName } from "./threadFolders.ts";

/**
 * Threads started from a sidebar folder, by scoped thread key. `thread.create` carries no
 * tags, so each app tags the thread once its server thread exists; until then the header
 * shows this folder. In memory only: a thread created after an app reload lands outside.
 */
const pending = new Map<string, { readonly folder: string; sent: boolean }>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribePendingThreadFolders(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether any started thread still waits to land in its folder. */
export function hasPendingThreadFolders(): boolean {
  return pending.size > 0;
}

export function readPendingThreadFolder(threadKey: string): string | null {
  return pending.get(threadKey)?.folder ?? null;
}

export function rememberThreadFolder(threadKey: string, folder: string) {
  pending.set(threadKey, { folder, sent: false });
  notify();
}

export function forgetThreadFolder(threadKey: string) {
  if (pending.delete(threadKey)) notify();
}

/** The folder a thread shows in: its folder tag, or else the folder it is waiting to land in. */
export function resolveThreadFolderPath(
  tags: ReadonlyArray<string> | null | undefined,
  pendingFolder: string | null,
): string | null {
  return threadFolderName(tags) ?? pendingFolder;
}

/**
 * The created threads still to move into the folder they were started from; each move is
 * handed out once. A thread that shows any folder tag is done (landed, or moved by the user).
 */
export function takeCreatedThreadFolderMoves<
  T extends { readonly tags?: ReadonlyArray<string> | null | undefined },
>(threads: Iterable<T>, keyOf: (thread: T) => string): Array<{ thread: T; folder: string }> {
  if (pending.size === 0) return [];
  const moves: Array<{ thread: T; folder: string }> = [];
  let changed = false;
  for (const thread of threads) {
    const key = keyOf(thread);
    const entry = pending.get(key);
    if (entry === undefined) continue;
    if (threadFolderName(thread.tags) !== null) {
      pending.delete(key);
      changed = true;
      continue;
    }
    if (entry.sent) continue;
    entry.sent = true;
    moves.push({ thread, folder: entry.folder });
  }
  if (changed) notify();
  return moves;
}
