import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import type { ThreadListV2ListItem, ThreadListV2ThreadListItem } from "./threadListV2";
import {
  buildThreadListV2FolderMenuAction,
  groupThreadListV2Folders,
  threadListFolderCollapseKey,
  threadListV2TreeInset,
  threadListV2TreeMetrics,
} from "./threadListFolders";

const environmentId = EnvironmentId.make("environment-test");
const projectA = ProjectId.make("project-a");
const projectB = ProjectId.make("project-b");

function thread(
  id: string,
  options: {
    readonly project?: ProjectId;
    readonly tags?: readonly string[];
    readonly launchedFrom?: string;
  } = {},
): EnvironmentThreadShell {
  return makeThreadShellFixture({
    environmentId,
    id: ThreadId.make(id),
    title: id,
    projectId: options.project ?? projectA,
    tags: options.tags ?? [],
    ...(options.launchedFrom === undefined
      ? {}
      : { launchedFromThreadId: ThreadId.make(options.launchedFrom) }),
  });
}

function item(shell: EnvironmentThreadShell): ThreadListV2ThreadListItem {
  return {
    type: "v2-thread",
    key: `v2-thread:${shell.environmentId}:${shell.id}`,
    item: {
      thread: shell,
      variant: "card",
      snoozed: false,
      pinned: false,
      wokeAt: null,
      isLast: false,
    },
    snoozeWakeLabelText: undefined,
    timeLabel: "",
    snoozePresetMinute: undefined,
    showTrailingDivider: false,
    hasQueuedMessages: false,
    canMoveUp: false,
    canMoveDown: false,
  };
}

const projectOf = (shell: EnvironmentThreadShell) =>
  shell.projectId === projectA
    ? { key: "scope:a", title: "Project A" }
    : { key: "scope:b", title: "Project B" };

function describeRows(rows: ReadonlyArray<ThreadListV2ListItem>) {
  return rows.map((row) => {
    switch (row.type) {
      case "v2-project-folder":
        return `# ${row.title} (${row.count})${row.expanded ? "" : " +"}`;
      case "v2-thread-folder":
        return `${"  ".repeat(row.depth + 1)}[${row.path}] (${row.count})${row.expanded ? "" : " +"}`;
      case "v2-thread": {
        const placement = row.folder!;
        return `${"  ".repeat(placement.depth + 1)}${row.item.thread.id}${
          placement.nestedCount > 0
            ? ` (${placement.nestedCount}${placement.nestedCollapsed ? " +" : ""})`
            : ""
        }`;
      }
      default:
        return row.type;
    }
  });
}

const threads = [
  thread("loose-1"),
  thread("in-data", { tags: ["folder:Data"] }),
  thread("in-ingest", { tags: ["folder:Data/Ingest"] }),
  thread("child", { launchedFrom: "in-data" }),
  thread("other-project", { project: projectB }),
];

describe("groupThreadListV2Folders", () => {
  it("lists each project, its folders and subfolders, then loose threads, nesting launched threads", () => {
    expect(
      describeRows(
        groupThreadListV2Folders({
          threadItems: threads.map(item),
          projectOf,
          isCollapsed: () => false,
          selectedThreadKey: null,
        }),
      ),
    ).toEqual([
      "# Project A (4)",
      "  [Data] (2)",
      "    [Data/Ingest] (1)",
      "      in-ingest",
      "    in-data (1)",
      "      child",
      "  loose-1",
      "# Project B (1)",
      "  other-project",
    ]);
  });

  it("hides what a collapsed project, folder or parent holds, except the open thread", () => {
    const collapsed = new Set([
      threadListFolderCollapseKey.project("scope:b"),
      threadListFolderCollapseKey.folder("scope:a", "Data/Ingest"),
      threadListFolderCollapseKey.children(`${environmentId}:in-data`),
    ]);
    expect(
      describeRows(
        groupThreadListV2Folders({
          threadItems: threads.map(item),
          projectOf,
          isCollapsed: (key) => collapsed.has(key),
          selectedThreadKey: `${environmentId}:in-ingest`,
        }),
      ),
    ).toEqual([
      "# Project A (4)",
      "  [Data] (2)",
      "    [Data/Ingest] (1) +",
      "      in-ingest",
      "    in-data (1 +)",
      "  loose-1",
      "# Project B (1) +",
    ]);
  });

  it("gives each thread row its project's folder paths and its own folder for the menu", () => {
    const rows = groupThreadListV2Folders({
      threadItems: threads.map(item),
      projectOf,
      isCollapsed: () => false,
      selectedThreadKey: null,
    });
    const placement = (id: string) =>
      rows.flatMap((row) => (row.type === "v2-thread" && row.item.thread.id === id ? [row] : []))[0]
        ?.folder;
    expect(placement("in-ingest")).toMatchObject({
      folderPaths: "Data\nData/Ingest",
      currentFolder: "Data/Ingest",
      nested: false,
    });
    expect(placement("child")).toMatchObject({ nested: true });
    expect(placement("other-project")).toMatchObject({ folderPaths: "", currentFolder: null });
  });
});

describe("buildThreadListV2FolderMenuAction", () => {
  const placement = {
    depth: 1,
    nestedCount: 0,
    nestedCollapsed: false,
    nested: false,
    folderPaths: "Data\nData/Ingest",
  };

  it("offers the project's folders, a new folder, a subfolder of the current one and removal", () => {
    const action = buildThreadListV2FolderMenuAction({ ...placement, currentFolder: "Data" });
    expect(action?.title).toBe("Move to folder");
    expect(
      action?.subactions?.map((child) => [child.id, child.title, child.state ?? "off"]),
    ).toEqual([
      ["folder-move:Data", "Data", "on"],
      ["folder-move:Data/Ingest", "Data / Ingest", "off"],
      ["folder-new", "New folder…", "off"],
      ["folder-new-sub", "New subfolder in Data…", "off"],
      ["folder-remove", "Remove from folder", "off"],
    ]);
  });

  it("offers only a new folder to a loose thread in a project without folders", () => {
    const action = buildThreadListV2FolderMenuAction({
      ...placement,
      folderPaths: "",
      currentFolder: null,
    });
    expect(action?.subactions?.map((child) => child.id)).toEqual(["folder-new"]);
  });

  it("offers nothing on a thread listed under another thread", () => {
    expect(
      buildThreadListV2FolderMenuAction({ ...placement, nested: true, currentFolder: null }),
    ).toBeNull();
  });
});

describe("threadListV2TreeMetrics", () => {
  it("sizes the leading icon from the body text and steps one icon plus its gap per level", () => {
    expect(threadListV2TreeMetrics({ bodyFontSize: 16, fontScale: 1 })).toEqual({
      iconSize: 20,
      indentStep: 28,
    });
    expect(threadListV2TreeMetrics({ bodyFontSize: 16, fontScale: 1.5 })).toEqual({
      iconSize: 30,
      indentStep: 38,
    });
  });

  it("indents folders and threads alike: a level's icon sits where its parent's label starts", () => {
    const metrics = threadListV2TreeMetrics({ bodyFontSize: 16, fontScale: 1 });
    expect(threadListV2TreeInset(0, metrics)).toBe(0);
    expect(threadListV2TreeInset(1, metrics)).toBe(metrics.iconSize + 8);
    expect(threadListV2TreeInset(3, metrics)).toBe(84);
  });
});
