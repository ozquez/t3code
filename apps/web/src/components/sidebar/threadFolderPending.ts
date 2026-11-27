import { threadFolderName } from "@t3tools/client-runtime/state/thread-folders";

/**
 * Threads started from a sidebar folder row, by scoped thread key. `thread.create` carries no
 * tags, so the folder tag is set once the server thread shows up (after its first message).
 * Kept in memory: a draft left unsent across a reload starts outside the folder.
 */
const pendingFolderByThreadKey = new Map<string, string>();

export function rememberThreadFolder(threadKey: string, folder: string) {
  pendingFolderByThreadKey.set(threadKey, folder);
}

export function forgetThreadFolder(threadKey: string) {
  pendingFolderByThreadKey.delete(threadKey);
}

/** The created threads still to move into the folder they were started from; each is taken once. */
export function takeCreatedThreadFolderMoves<
  T extends { readonly tags?: ReadonlyArray<string> | null | undefined },
>(threads: Iterable<T>, keyOf: (thread: T) => string): Array<{ thread: T; folder: string }> {
  if (pendingFolderByThreadKey.size === 0) return [];
  const moves: Array<{ thread: T; folder: string }> = [];
  for (const thread of threads) {
    const key = keyOf(thread);
    const folder = pendingFolderByThreadKey.get(key);
    if (folder === undefined) continue;
    pendingFolderByThreadKey.delete(key);
    if (threadFolderName(thread.tags) !== folder) moves.push({ thread, folder });
  }
  return moves;
}
