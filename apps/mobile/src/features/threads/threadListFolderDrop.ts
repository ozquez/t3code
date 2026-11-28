import {
  projectFolderDropId,
  resolveSidebarFolderDrop,
  threadFolderDropId,
  type SidebarFolderDropTarget,
} from "@t3tools/client-runtime/state/thread-folder-drop";

import { threadKeyOf } from "./threadListFolders";
import type { ThreadListV2ListItem } from "./threadListV2";

/**
 * The drop id a row of the folder tree answers to while a thread is dragged (see
 * `resolveSidebarFolderDrop`): a project or folder row, or a thread row by its thread key.
 * Null for rows that take no drop, such as threads listed under another thread.
 */
export function threadListV2FolderDropIdOf(row: ThreadListV2ListItem): string | null {
  switch (row.type) {
    case "v2-project-folder":
      return projectFolderDropId(row.projectKey);
    case "v2-thread-folder":
      return threadFolderDropId(row.projectKey, row.path);
    case "v2-thread":
      return row.folder === undefined || row.folder.nested ? null : threadKeyOf(row.item.thread);
    default:
      return null;
  }
}

/** Drop targets of the listed folder tree, keyed by `threadListV2FolderDropIdOf`. */
export function buildThreadListV2FolderDropTargets(
  rows: ReadonlyArray<ThreadListV2ListItem>,
): ReadonlyMap<string, SidebarFolderDropTarget> {
  const targets = new Map<string, SidebarFolderDropTarget>();
  for (const row of rows) {
    const id = threadListV2FolderDropIdOf(row);
    if (id === null) continue;
    if (row.type === "v2-project-folder") {
      targets.set(id, { projectKey: row.projectKey, folder: null, threadKey: null });
    } else if (row.type === "v2-thread-folder") {
      targets.set(id, { projectKey: row.projectKey, folder: row.path, threadKey: null });
    } else if (row.type === "v2-thread" && row.folder !== undefined) {
      targets.set(id, {
        projectKey: row.folder.projectKey,
        folder: row.folder.currentFolder,
        threadKey: id,
      });
    }
  }
  return targets;
}

/**
 * The folder or project row that lights up while `activeKey` hovers `overId`: the one a move
 * lands in, also over one of its threads. Null when the drop would move nothing.
 */
export function resolveThreadListV2FolderDropHighlight(
  targets: ReadonlyMap<string, SidebarFolderDropTarget>,
  activeKey: string,
  overId: string,
): string | null {
  const drop = resolveSidebarFolderDrop(targets, activeKey, overId);
  const target = targets.get(overId);
  if (drop?.kind !== "move" || target === undefined) return null;
  return drop.folder === null
    ? projectFolderDropId(target.projectKey)
    : threadFolderDropId(target.projectKey, drop.folder);
}
