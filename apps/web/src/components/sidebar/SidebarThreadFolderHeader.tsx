import type { ContextMenuSource } from "@t3tools/contracts";
import { useDroppable } from "@dnd-kit/core";
import { ChevronDownIcon, FolderIcon } from "lucide-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { threadFolderDropId } from "./threadFolderDrop";

/** Open/closed preference key for a user folder inside a project folder. */
export function threadFolderExpansionKey(projectKey: string, name: string) {
  return `thread-folder:${projectKey}:${name}`;
}

/** The user folder's sidebar tree row; its thread rows name it as their parent. */
export function threadFolderRowId(projectKey: string, name: string) {
  return `thread-folder:${projectKey}:${name}`;
}

/**
 * A user folder inside a boring sidebar project folder. It is a `folder:<name>` thread
 * tag, so it lists the project's active threads that carry it. The count shows while closed.
 */
export const SidebarThreadFolderHeader = memo(function SidebarThreadFolderHeader(props: {
  projectKey: string;
  name: string;
  collapsed: boolean;
  threadCount: number;
  navigationParent: string;
  onToggle: (projectKey: string, name: string) => void;
  onContextMenu: (
    projectKey: string,
    name: string,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const { projectKey, name, collapsed } = props;
  // A dragged thread dropped here moves into this folder.
  const { setNodeRef, isOver } = useDroppable({ id: threadFolderDropId(projectKey, name) });
  return (
    <li ref={setNodeRef} data-testid="sidebar-thread-folder" className="list-none">
      <button
        type="button"
        data-sidebar-row={threadFolderRowId(projectKey, name)}
        data-sidebar-parent={props.navigationParent}
        aria-expanded={!collapsed}
        onClick={() => props.onToggle(projectKey, name)}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            projectKey,
            name,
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
