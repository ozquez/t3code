/**
 * Drag and drop between user folders (`folder:<path>` thread tags) inside project folders.
 * A drop target is a folder or subfolder row, a project folder row, or a thread row; each
 * stands for one folder path of one project, or for no folder (`null`).
 */

export interface SidebarFolderDropTarget {
  readonly projectKey: string;
  readonly folder: string | null;
}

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
    const loose = { projectKey, folder: null };
    targets.set(projectFolderDropId(projectKey), loose);
    for (const thread of projectFolder.threads) targets.set(keyOf(thread), loose);
    for (const threadFolder of projectFolder.threadFolders) {
      const target = { projectKey, folder: threadFolder.path };
      targets.set(threadFolderDropId(projectKey, threadFolder.path), target);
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
