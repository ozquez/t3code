import type { ContextMenuSource } from "@t3tools/contracts";
import { useDroppable } from "@dnd-kit/core";
import { ChevronDownIcon, FolderIcon } from "lucide-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { threadFolderDropId } from "./threadFolderDrop";

/** Open/closed preference key for a user folder (by path) inside a project folder. */
export function threadFolderExpansionKey(projectKey: string, path: string) {
  return `thread-folder:${projectKey}:${path}`;
}

/** The user folder's sidebar tree row; its thread and subfolder rows name it as their parent. */
export function threadFolderRowId(projectKey: string, path: string) {
  return `thread-folder:${projectKey}:${path}`;
}

// Scale classes, so each subfolder level indents one step.
const FOLDER_DEPTH_INDENT = ["", "pl-4", "pl-8", "pl-12"] as const;

/**
 * A user folder or subfolder inside a boring sidebar project folder. It is a `folder:<path>`
 * thread tag, so it lists the project's active threads that carry it, after its subfolders.
 * The count of threads in it and its subfolders shows while closed.
 */
export const SidebarThreadFolderHeader = memo(function SidebarThreadFolderHeader(props: {
  projectKey: string;
  path: string;
  name: string;
  /** 0 for a top-level folder. */
  depth: number;
  collapsed: boolean;
  threadCount: number;
  navigationParent: string;
  onToggle: (projectKey: string, path: string) => void;
  onContextMenu: (
    projectKey: string,
    path: string,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const { projectKey, path, name, collapsed } = props;
  // A dragged thread dropped here moves into this folder.
  const { setNodeRef, isOver } = useDroppable({ id: threadFolderDropId(projectKey, path) });
  return (
    <li
      ref={setNodeRef}
      data-testid="sidebar-thread-folder"
      className={cn("list-none", FOLDER_DEPTH_INDENT[Math.min(props.depth, 3)])}
    >
      <button
        type="button"
        data-sidebar-row={threadFolderRowId(projectKey, path)}
        data-sidebar-parent={props.navigationParent}
        aria-expanded={!collapsed}
        onClick={() => props.onToggle(projectKey, path)}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            projectKey,
            path,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
        className={cn(
          "flex h-7 w-full cursor-pointer items-center gap-2 rounded-(--control-radius) px-(--sidebar-row-content-inset) text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          isOver && "bg-sidebar-row-hover ring-1 ring-inset ring-ring",
        )}
      >
        <FolderIcon aria-hidden className="ml-2 size-3.5 shrink-0 text-sidebar-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-sm text-sidebar-foreground/85">{name}</span>
        {collapsed ? (
          <span className="text-xs tabular-nums text-sidebar-muted-foreground">
            {props.threadCount}
          </span>
        ) : null}
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground transition-transform",
            collapsed && "-rotate-90",
          )}
        />
      </button>
    </li>
  );
});
