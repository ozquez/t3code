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

interface FolderDragRow {
  readonly key: string;
  /** The user folder the row's thread sits in; null for a loose thread. */
  readonly folder: string | null;
  /** The row's layout box, without drag transforms. */
  readonly rect: { readonly top: number; readonly height: number };
}

/**
 * How far `item` slides while `active` is dragged over `over` (null: a folder or project row),
 * previewing `planThreadFolderReorder`: within one user folder, the rows between the dragged
 * thread's place and the target slide over by its height, so the gap opens where it lands.
 */
export function threadFolderReorderShift(input: {
  readonly active: FolderDragRow;
  readonly over: FolderDragRow | null;
  readonly item: FolderDragRow;
  /** Space between two rows. */
  readonly gap: number;
}): number {
  const { active, over, item } = input;
  if (
    over === null ||
    active.folder === null ||
    over.folder !== active.folder ||
    item.folder !== active.folder ||
    item.key === active.key
  ) {
    return 0;
  }
  const travel = active.rect.height + input.gap;
  const top = item.rect.top;
  if (over.rect.top > active.rect.top && top > active.rect.top && top <= over.rect.top) {
    return -travel;
  }
  if (over.rect.top < active.rect.top && top < active.rect.top && top >= over.rect.top) {
    return travel;
  }
  return 0;
}
