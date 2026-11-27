/**
 * Drag and drop between user folders (`folder:<path>` thread tags) inside project folders.
 * A drop target is a folder or subfolder row, a project folder row, or a thread row; each
 * stands for one folder path of one project, or for no folder (`null`).
 */

export interface SidebarFolderDropTarget {
  readonly projectKey: string;
  readonly folder: string | null;
  /** Set for a thread row: the dragged thread lands at this thread. */
  readonly threadKey: string | null;
}

export type SidebarFolderDrop =
  /** Into `folder` (null: out of folders), at `overThreadKey` when dropped on a thread there. */
  | { readonly kind: "move"; readonly folder: string | null; readonly overThreadKey: string | null }
  /** To the place of another thread of its own folder. */
  | { readonly kind: "reorder"; readonly folder: string; readonly overThreadKey: string };

export function projectFolderDropId(projectKey: string) {
  return `sidebar-folder-drop:${JSON.stringify([projectKey])}`;
}

export function threadFolderDropId(projectKey: string, path: string) {
  return `sidebar-folder-drop:${JSON.stringify([projectKey, path])}`;
}

/**
 * Drop targets of the rendered project folders, keyed by droppable id. `threadFolders` lists
 * every folder and subfolder with its own threads.
 */
export function buildSidebarFolderDropTargets<TThread>(
  projectFolders: ReadonlyArray<{
    readonly group: { readonly projectKey: string };
    readonly threadFolders: ReadonlyArray<{
      readonly path: string;
      readonly allThreads: ReadonlyArray<TThread>;
    }>;
    readonly threads: ReadonlyArray<TThread>;
  }>,
  keyOf: (thread: TThread) => string,
): ReadonlyMap<string, SidebarFolderDropTarget> {
  const targets = new Map<string, SidebarFolderDropTarget>();
  for (const projectFolder of projectFolders) {
    const projectKey = projectFolder.group.projectKey;
    targets.set(projectFolderDropId(projectKey), { projectKey, folder: null, threadKey: null });
    for (const thread of projectFolder.threads) {
      const threadKey = keyOf(thread);
      targets.set(threadKey, { projectKey, folder: null, threadKey });
    }
    for (const threadFolder of projectFolder.threadFolders) {
      const folder = threadFolder.path;
      targets.set(threadFolderDropId(projectKey, folder), { projectKey, folder, threadKey: null });
      for (const thread of threadFolder.allThreads) {
        const threadKey = keyOf(thread);
        targets.set(threadKey, { projectKey, folder, threadKey });
      }
    }
  }
  return targets;
}

/**
 * What dropping a dragged thread on `overId` does, or null for nothing. Threads move only
 * within their own project. Loose threads keep their recency order, so only threads in a
 * user folder reorder, and a drop among loose threads only takes a thread out of its folder.
 */
export function resolveSidebarFolderDrop(
  targets: ReadonlyMap<string, SidebarFolderDropTarget>,
  activeKey: string,
  overId: string,
): SidebarFolderDrop | null {
  const source = targets.get(activeKey);
  const target = targets.get(overId);
  if (source === undefined || target === undefined) return null;
  if (source.projectKey !== target.projectKey || target.threadKey === activeKey) return null;
  const overThreadKey = target.folder === null ? null : target.threadKey;
  if (source.folder !== target.folder) {
    return { kind: "move", folder: target.folder, overThreadKey };
  }
  return target.folder !== null && overThreadKey !== null
    ? { kind: "reorder", folder: target.folder, overThreadKey }
    : null;
}
