import { planPinnedReorder } from "@t3tools/client-runtime/state/thread-sort";

/**
 * Manual order inside a sidebar user folder, stored as each thread's active order key
 * (`thread.active.reorder`). A thread dropped on another thread of the folder takes its place:
 * moving down it lands after that thread, moving up or arriving from elsewhere, before it.
 * Returns the new order and the key writes, or null when nothing moves.
 */
export function planThreadFolderReorder(input: {
  /** The folder's own threads, in their shown order. */
  readonly orderedKeys: readonly string[];
  /** Stored active order keys by thread key; unarranged threads have none. */
  readonly keysById: ReadonlyMap<string, string | null | undefined>;
  readonly movedKey: string;
  readonly overKey: string;
}): {
  readonly order: readonly string[];
  readonly assignments: ReadonlyArray<{ readonly id: string; readonly orderKey: string }>;
} | null {
  const { orderedKeys, movedKey, overKey } = input;
  if (movedKey === overKey) return null;
  const overIndex = orderedKeys.indexOf(overKey);
  if (overIndex < 0) return null;
  const order = orderedKeys.filter((key) => key !== movedKey);
  // As dnd-kit's arrayMove: the moved thread takes the index of the row it covers.
  order.splice(overIndex, 0, movedKey);
  const keysById = new Map(order.map((key) => [key, input.keysById.get(key) ?? null] as const));
  return {
    order,
    assignments: planPinnedReorder({ orderedIds: order, keysById, movedId: movedKey }),
  };
}
