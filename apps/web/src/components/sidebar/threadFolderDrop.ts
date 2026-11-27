/**
 * Drag and drop between user folders (`folder:<name>` thread tags) inside project folders.
 * A drop target is a folder row, a project folder row, or a thread row; each stands for
 * one folder of one project, or for no folder (`null`).
 */

export interface SidebarFolderDropTarget {
  readonly projectKey: string;
  readonly folder: string | null;
}

export function projectFolderDropId(projectKey: string) {
  return `sidebar-folder-drop:${JSON.stringify([projectKey])}`;
}

export function threadFolderDropId(projectKey: string, name: string) {
  return `sidebar-folder-drop:${JSON.stringify([projectKey, name])}`;
}

/** Drop targets of the rendered project folders, keyed by droppable id. */
export function buildSidebarFolderDropTargets<TThread>(
  projectFolders: ReadonlyArray<{
    readonly group: { readonly projectKey: string };
    readonly threadFolders: ReadonlyArray<{
      readonly name: string;
      readonly allThreads: ReadonlyArray<TThread>;
    }>;
    readonly threads: ReadonlyArray<TThread>;
  }>,
  keyOf: (thread: TThread) => string,
): ReadonlyMap<string, SidebarFolderDropTarget> {
  const targets = new Map<string, SidebarFolderDropTarget>();
  for (const projectFolder of projectFolders) {
    const projectKey = projectFolder.group.projectKey;
    const loose = { projectKey, folder: null };
    targets.set(projectFolderDropId(projectKey), loose);
    for (const thread of projectFolder.threads) targets.set(keyOf(thread), loose);
    for (const threadFolder of projectFolder.threadFolders) {
      const target = { projectKey, folder: threadFolder.name };
      targets.set(threadFolderDropId(projectKey, threadFolder.name), target);
      for (const thread of threadFolder.allThreads) targets.set(keyOf(thread), target);
    }
  }
  return targets;
}

/**
 * The folder a dragged thread moves to when dropped on `overId`, or null for no move.
 * Threads move only within their own project, and only to a different folder.
 */
export function resolveSidebarFolderDrop(
  targets: ReadonlyMap<string, SidebarFolderDropTarget>,
  activeKey: string,
  overId: string,
): { readonly folder: string | null } | null {
  const source = targets.get(activeKey);
  const target = targets.get(overId);
  if (source === undefined || target === undefined) return null;
  if (source.projectKey !== target.projectKey || source.folder === target.folder) return null;
  return { folder: target.folder };
}
