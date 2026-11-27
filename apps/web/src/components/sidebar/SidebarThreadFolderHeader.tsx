import type { ContextMenuSource } from "@t3tools/contracts";
import { useSortable } from "@dnd-kit/sortable";
import { ChevronDownIcon, FolderIcon, SquarePenIcon } from "lucide-react";
import { T, useGT, Var } from "gt-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { threadFolderDropId } from "./threadFolderDrop";

/** Open/closed preference key for a user folder (by path) inside a project folder. */
export function threadFolderExpansionKey(projectKey: string, path: string) {
  return `thread-folder:${projectKey}:${path}`;
}

/** The user folder's sidebar tree row; its thread and subfolder rows name it as their parent. */
export function threadFolderRowId(projectKey: string, path: string) {
  return `thread-folder:${projectKey}:${path}`;
}

// Folder rows never drag or move; they are sortable only so the dragged row keeps its transform.
const FOLDER_ROW_SORTABLE_DISABLED = { draggable: true, droppable: false } as const;
const holdStill = () => false;

/** Highlight of a folder row a dragged thread would move into. */
export const FOLDER_DROP_TARGET_CLASS_NAME = "bg-primary/10 ring-1 ring-inset ring-primary/50";

// Scale classes, so each subfolder level indents one step.
// Thread rows indent one step past their folder (see SidebarThreadRow), with the same cap.
const FOLDER_DEPTH_INDENT = ["", "pl-4", "pl-8", "pl-12", "pl-16"] as const;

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
  /** A dragged thread would move into this folder, whether over this row or one of its threads. */
  isDropTarget: boolean;
  collapsed: boolean;
  threadCount: number;
  navigationParent: string;
  onToggle: (projectKey: string, path: string) => void;
  /** Starts a thread in the project that lands in this folder. */
  onNewThread: (projectKey: string, path: string) => void;
  onContextMenu: (
    projectKey: string,
    path: string,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const { projectKey, path, name, collapsed } = props;
  const rowId = threadFolderRowId(projectKey, path);
  // A dragged thread dropped here moves into this folder.
  const { setNodeRef, isOver } = useSortable({
    id: threadFolderDropId(projectKey, path),
    disabled: FOLDER_ROW_SORTABLE_DISABLED,
    animateLayoutChanges: holdStill,
  });
  return (
    <li
      ref={setNodeRef}
      data-testid="sidebar-thread-folder"
      className={cn(
        "group/thread-folder relative list-none",
        FOLDER_DEPTH_INDENT[Math.min(props.depth, 4)],
      )}
    >
      <button
        type="button"
        data-sidebar-row={rowId}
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
          "flex h-7 w-full cursor-pointer items-center gap-2 rounded-(--control-radius) px-(--sidebar-row-content-inset) text-left outline-none transition-[background-color,box-shadow] duration-150 hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          (isOver || props.isDropTarget) && FOLDER_DROP_TARGET_CLASS_NAME,
        )}
      >
        <FolderIcon aria-hidden className="ml-2 size-3.5 shrink-0 text-sidebar-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-sm text-sidebar-foreground/85">{name}</span>
        {collapsed ? (
          <span className="text-xs tabular-nums text-sidebar-muted-foreground group-hover/thread-folder:invisible group-has-[[data-sidebar-action-for]:focus]/thread-folder:invisible pointer-coarse:invisible">
            {props.threadCount}
          </span>
        ) : null}
        {/* Room for the new-thread button while it shows. */}
        <span className="hidden size-5 shrink-0 group-hover/thread-folder:block group-has-[[data-sidebar-action-for]:focus]/thread-folder:block pointer-coarse:block" />
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground transition-transform",
            collapsed && "-rotate-90",
          )}
        />
      </button>
      {/* Left of the chevron, over the count, which hides on hover or focus. */}
      <span className="absolute inset-y-0 right-6 flex items-center opacity-0 focus-within:opacity-100 group-hover/thread-folder:opacity-100 pointer-coarse:opacity-100">
        <SharedTooltipTrigger
          render={
            <Button
              data-sidebar-action-for={rowId}
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt("New thread in {folder}", { folder: name })}
              onClick={() => props.onNewThread(projectKey, path)}
            />
          }
          label={
            <T>
              New thread in <Var>{name}</Var>
            </T>
          }
        >
          <SquarePenIcon aria-hidden />
        </SharedTooltipTrigger>
      </span>
    </li>
  );
});
