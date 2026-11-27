import { threadFolderName } from "@t3tools/client-runtime/state/thread-folders";
import { generateSpreadPinOrderKeys } from "@t3tools/client-runtime/state/thread-sort";

/**
 * Undo of sidebar folder changes. A folder move is undone by moving each thread back to the
 * folder its tags held before; a manual reorder by writing back the order keys it replaced.
 */
export function planThreadFolderRestore<T>(
  entries: ReadonlyArray<{
    readonly thread: T;
    readonly before: ReadonlyArray<string> | null | undefined;
  }>,
): Array<{ folder: string | null; threads: T[] }> {
  const groups = new Map<string | null, T[]>();
  for (const { thread, before } of entries) {
    const folder = threadFolderName(before);
    const members = groups.get(folder);
    if (members) members.push(thread);
    else groups.set(folder, [thread]);
  }
  return [...groups].map(([folder, threads]) => ({ folder, threads }));
}

/**
 * Key writes that bring a folder back to `previousOrder`. Each written thread that had a key
 * gets it back. An active order key cannot be cleared, so when a written thread had none, the
 * whole folder gets fresh keys in its previous order, which shows the same order as before.
 */
export function planThreadFolderOrderRestore(input: {
  readonly previousOrder: readonly string[];
  readonly previousKeys: ReadonlyMap<string, string | null | undefined>;
  readonly writtenIds: readonly string[];
}): Array<{ id: string; orderKey: string }> {
  const { previousOrder, previousKeys, writtenIds } = input;
  if (writtenIds.every((id) => previousKeys.get(id) != null)) {
    return writtenIds.map((id) => ({ id, orderKey: previousKeys.get(id)! }));
  }
  const keys = generateSpreadPinOrderKeys(previousOrder.length);
  return previousOrder.map((id, index) => ({ id, orderKey: keys[index]! }));
}

interface UndoClaim {
  readonly isCurrent: () => boolean;
  readonly finish: () => void;
}

/** One Undo claim for a change to several threads: stale once any thread changes again. */
export function combineThreadUndoClaims(claims: ReadonlyArray<UndoClaim>): UndoClaim {
  return {
    isCurrent: () => claims.every((claim) => claim.isCurrent()),
    finish: () => {
      for (const claim of claims) claim.finish();
    },
  };
}
