import type { MenuAction } from "@react-native-menu/menu";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  buildThreadFolderTree,
  flattenThreadFolderTree,
  isWithinThreadFolder,
  threadFolderLabel,
  threadFolderName,
  threadFolderNames,
} from "@t3tools/client-runtime/state/thread-folders";
import {
  projectFolderDropId,
  resolveSidebarFolderDrop,
  threadFolderDropId,
  type SidebarFolderDropTarget,
} from "@t3tools/client-runtime/state/thread-folder-drop";
import { msg } from "gt-react-native";

import { m, type MessageResolver } from "../../i18n/messages";
import {
  buildThreadNesting,
  flattenNestedThread,
  threadNestParentId,
} from "@t3tools/client-runtime/state/thread-nesting";
import { sortThreadFolderMembers } from "@t3tools/client-runtime/state/thread-sort";

import type { ThreadListV2ListItem } from "./threadListV2";

/**
 * Sidebar folders on mobile: active threads grouped by project, then by user folders
 * (`folder:<path>` tags), with threads launched or forked from another listed under it.
 */

/** Where a thread row sits in the folder tree; set only with Sidebar folders on. */
export interface ThreadListV2FolderPlacement {
  /** The project folder it is listed in. */
  readonly projectKey: string;
  /** Indent levels inside its project. */
  readonly depth: number;
  /** Threads nested under it at any depth. */
  readonly nestedCount: number;
  readonly nestedCollapsed: boolean;
  /** Listed under another thread, so it follows that thread and takes no folder moves. */
  readonly nested: boolean;
  /** The project's folder paths, newline-separated, for the Move to folder menu. */
  readonly folderPaths: string;
  readonly currentFolder: string | null;
}

export interface ThreadListV2ProjectFolderListItem {
  readonly type: "v2-project-folder";
  readonly key: string;
  readonly projectKey: string;
  readonly title: string;
  readonly count: number;
  readonly expanded: boolean;
}

export interface ThreadListV2ThreadFolderListItem {
  readonly type: "v2-thread-folder";
  readonly key: string;
  readonly projectKey: string;
  readonly path: string;
  readonly name: string;
  /** 0 for a top-level folder. */
  readonly depth: number;
  /** Threads in it and its subfolders. */
  readonly count: number;
  readonly expanded: boolean;
}

/** Keys of the collapsed-state preference; absent means expanded. */
export const threadListFolderCollapseKey = {
  project: (projectKey: string) => `project:${projectKey}`,
  folder: (projectKey: string, path: string) => `folder:${projectKey}:${path}`,
  children: (threadKey: string) => `children:${threadKey}`,
};

/** Space between a tree row's leading icon and its label. */
const TREE_ICON_GAP = 8;

/**
 * One scale for the folder tree: folder icons, thread project icons and their labels share
 * the body text's icon size, so folders and threads line up in one column per level.
 */
export function threadListV2TreeMetrics(input: {
  readonly bodyFontSize: number;
  readonly fontScale: number;
}): { readonly iconSize: number; readonly indentStep: number } {
  const iconSize = input.bodyFontSize * 1.25 * input.fontScale;
  return { iconSize, indentStep: iconSize + TREE_ICON_GAP };
}

/** How far a row at `depth` starts from its project's edge; one level is one icon and gap. */
export function threadListV2TreeInset(
  depth: number,
  metrics: { readonly indentStep: number },
): number {
  return depth * metrics.indentStep;
}

const threadKeyOf = (thread: EnvironmentThreadShell) => `${thread.environmentId}:${thread.id}`;

function nestParentKeyOf(thread: EnvironmentThreadShell): string | null {
  const parentId = threadNestParentId(thread);
  return parentId === null ? null : `${thread.environmentId}:${parentId}`;
}

/**
 * The active rows grouped into project and folder rows, in the order the projects' threads
 * first appear. Threads keep their manual order inside a folder (`sortThreadFolderMembers`).
 */
type FolderGroupRow<TItem> =
  | (TItem & { readonly folder: ThreadListV2FolderPlacement })
  | ThreadListV2ProjectFolderListItem
  | ThreadListV2ThreadFolderListItem;

export function groupThreadListV2Folders<
  TItem extends { readonly item: { readonly thread: EnvironmentThreadShell } },
>(input: {
  /** Active rows, in their shown order. */
  readonly threadItems: ReadonlyArray<TItem>;
  readonly projectOf: (thread: EnvironmentThreadShell) => {
    readonly key: string;
    readonly title: string;
  } | null;
  readonly isCollapsed: (key: string) => boolean;
  /** The open thread stays listed under whatever is collapsed above it. */
  readonly selectedThreadKey: string | null;
}): Array<FolderGroupRow<TItem> | TItem> {
  const itemByThread = new Map(input.threadItems.map((entry) => [entry.item.thread, entry]));
  const projects = new Map<string, { title: string; threads: EnvironmentThreadShell[] }>();
  const unscoped: TItem[] = [];
  for (const entry of input.threadItems) {
    const project = input.projectOf(entry.item.thread);
    if (project === null) {
      unscoped.push(entry);
      continue;
    }
    const group = projects.get(project.key);
    if (group) group.threads.push(entry.item.thread);
    else projects.set(project.key, { title: project.title, threads: [entry.item.thread] });
  }
  const isOpen = (thread: EnvironmentThreadShell) =>
    threadKeyOf(thread) === input.selectedThreadKey;
  const rows: Array<FolderGroupRow<TItem>> = [];
  for (const [projectKey, project] of projects) {
    const expanded = !input.isCollapsed(threadListFolderCollapseKey.project(projectKey));
    rows.push({
      type: "v2-project-folder",
      key: `v2-project-folder:${projectKey}`,
      projectKey,
      title: project.title,
      count: project.threads.length,
      expanded,
    });
    const folderPaths = threadFolderNames(project.threads).join("\n");
    const threadRow = (
      thread: EnvironmentThreadShell,
      placement: Omit<ThreadListV2FolderPlacement, "projectKey" | "folderPaths" | "currentFolder">,
    ): FolderGroupRow<TItem> => ({
      ...itemByThread.get(thread)!,
      folder: {
        ...placement,
        projectKey,
        folderPaths,
        currentFolder: threadFolderName(thread.tags),
      },
    });
    if (!expanded) {
      rows.push(
        ...project.threads
          .filter(isOpen)
          .map((thread) =>
            threadRow(thread, { depth: 0, nestedCount: 0, nestedCollapsed: false, nested: false }),
          ),
      );
      continue;
    }
    const nesting = buildThreadNesting(project.threads, threadKeyOf, nestParentKeyOf);
    const withNested = (thread: EnvironmentThreadShell, depth: number) =>
      flattenNestedThread(thread, depth, nesting, {
        keyOf: threadKeyOf,
        isCollapsed: (key) => input.isCollapsed(threadListFolderCollapseKey.children(key)),
        keepWhenCollapsed: isOpen,
      }).map((nested) =>
        threadRow(nested.thread, {
          depth: nested.depth,
          nestedCount: nested.childCount,
          nestedCollapsed: nested.collapsed,
          nested: nested.parent !== null,
        }),
      );
    const tree = buildThreadFolderTree(nesting.roots, sortThreadFolderMembers);
    for (const row of flattenThreadFolderTree(tree.folders, {
      isCollapsed: (path) =>
        input.isCollapsed(threadListFolderCollapseKey.folder(projectKey, path)),
      keepWhenCollapsed: isOpen,
    })) {
      if (row.kind === "thread") {
        rows.push(...withNested(row.thread, row.depth));
        continue;
      }
      rows.push({
        type: "v2-thread-folder",
        key: `v2-thread-folder:${projectKey}:${row.path}`,
        projectKey,
        path: row.path,
        name: row.name,
        depth: row.depth,
        count: row.threadCount,
        expanded: !row.collapsed,
      });
    }
    for (const thread of tree.loose) rows.push(...withNested(thread, 0));
  }
  return [...rows, ...unscoped];
}

/**
 * The row menu's "Move to folder" submenu, as on desktop; null for a thread listed under
 * another thread, which follows that thread.
 */
export function buildThreadListV2FolderMenuAction(
  placement: ThreadListV2FolderPlacement,
  resolve: MessageResolver = m,
): MenuAction | null {
  if (placement.nested) return null;
  const paths = placement.folderPaths.length === 0 ? [] : placement.folderPaths.split("\n");
  const current = placement.currentFolder;
  return {
    id: "move-to-folder",
    title: resolve(msg("Move to folder")),
    image: "folder",
    subactions: [
      ...paths.map((path): MenuAction => ({
        id: `folder-move:${path}`,
        title: threadFolderLabel(path),
        ...(path === current ? { state: "on" as const } : {}),
      })),
      { id: "folder-new", title: resolve(msg("New folder…")) },
      ...(current === null
        ? []
        : [
            {
              id: "folder-new-sub",
              title: resolve(
                msg("New subfolder in {folder}…", { folder: threadFolderLabel(current) }),
              ),
            },
            { id: "folder-remove", title: resolve(msg("Remove from folder")) },
          ]),
    ],
  };
}

/** A folder row's long-press menu: start a thread in it, rename it, ungroup it. */
export function buildThreadListV2ThreadFolderRowActions(
  resolve: MessageResolver = m,
): MenuAction[] {
  return [
    {
      id: "new-thread-in-folder",
      title: resolve(msg("New thread in folder")),
      image: "square.and.pencil",
    },
    { id: "rename-folder", title: resolve(msg("Rename folder")), image: "pencil" },
    { id: "ungroup-folder", title: resolve(msg("Ungroup folder")), image: "folder" },
  ];
}

/**
 * The project a thread started from a folder row goes to: the first of the scope's projects
 * that holds a thread in the folder or one of its subfolders, else the scope's first project.
 */
export function threadFolderNewThreadProject<
  Ref extends { readonly environmentId: string; readonly projectId: string },
>(
  projectRefs: ReadonlyArray<Ref>,
  threads: ReadonlyArray<EnvironmentThreadShell>,
  path: string,
): Ref | null {
  const holder = projectRefs.find((ref) =>
    threads.some((thread) => {
      if (thread.environmentId !== ref.environmentId || thread.projectId !== ref.projectId) {
        return false;
      }
      const folder = threadFolderName(thread.tags);
      return folder !== null && isWithinThreadFolder(folder, path);
    }),
  );
  return holder ?? projectRefs[0] ?? null;
}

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

/** The id of the measured row under `y`, or null above, below or between rows. */
export function threadListV2RowAt(
  rows: ReadonlyArray<{ readonly id: string; readonly top: number; readonly height: number }>,
  y: number,
): string | null {
  return rows.find((row) => y >= row.top && y < row.top + row.height)?.id ?? null;
}
