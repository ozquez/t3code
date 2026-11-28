import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import {
  projectFolderDropId,
  resolveSidebarFolderDrop,
  threadFolderDropId,
} from "@t3tools/client-runtime/state/thread-folder-drop";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import type { ThreadListV2ListItem, ThreadListV2ThreadListItem } from "./threadListV2";
import {
  buildThreadListV2FolderMenuAction,
  buildThreadListV2ThreadFolderRowActions,
  groupThreadListV2Folders,
  threadFolderNewThreadProject,
  threadListV2RowAt,
  threadListFolderCollapseKey,
  threadListV2TreeInset,
  threadListV2TreeMetrics,
} from "./threadListFolders";
import {
  buildThreadListV2FolderDropTargets,
  resolveThreadListV2FolderDropHighlight,
  threadListV2FolderDropIdOf,
} from "./threadListFolderDrop";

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
    projectKey: "scope:a",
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

describe("folder drag and drop on the mobile tree", () => {
  const rows = groupThreadListV2Folders({
    threadItems: [...threads, thread("in-data-2", { tags: ["folder:Data"] })].map(item),
    projectOf,
    isCollapsed: () => false,
    selectedThreadKey: null,
  });
  const targets = buildThreadListV2FolderDropTargets(rows);
  const key = (id: string) => `${environmentId}:${id}`;
  const dataFolder = threadFolderDropId("scope:a", "Data");

  it("gives project, folder and thread rows a drop id, and launched threads none", () => {
    const idOf = (predicate: (row: ThreadListV2ListItem) => boolean) =>
      threadListV2FolderDropIdOf(rows.find(predicate)!);
    expect(idOf((row) => row.type === "v2-project-folder")).toBe(projectFolderDropId("scope:a"));
    expect(idOf((row) => row.type === "v2-thread-folder")).toBe(dataFolder);
    expect(idOf((row) => row.type === "v2-thread" && row.item.thread.id === "loose-1")).toBe(
      key("loose-1"),
    );
    expect(idOf((row) => row.type === "v2-thread" && row.item.thread.id === "child")).toBeNull();
    expect(targets.has(key("child"))).toBe(false);
  });

  it("moves a thread into the folder row it is dropped on", () => {
    expect(resolveSidebarFolderDrop(targets, key("loose-1"), dataFolder)).toEqual({
      kind: "move",
      folder: "Data",
      overThreadKey: null,
    });
  });

  it("moves a thread into the folder of a thread of another folder it is dropped on", () => {
    expect(resolveSidebarFolderDrop(targets, key("loose-1"), key("in-ingest"))).toEqual({
      kind: "move",
      folder: "Data/Ingest",
      overThreadKey: key("in-ingest"),
    });
  });

  it("takes a thread out of its folder when dropped on its project", () => {
    expect(
      resolveSidebarFolderDrop(targets, key("in-data"), projectFolderDropId("scope:a")),
    ).toEqual({ kind: "move", folder: null, overThreadKey: null });
  });

  it("reorders a thread dropped on another thread of its own folder", () => {
    expect(resolveSidebarFolderDrop(targets, key("in-data"), key("in-data-2"))).toEqual({
      kind: "reorder",
      folder: "Data",
      overThreadKey: key("in-data-2"),
    });
  });

  it("moves nothing across projects or for a launched thread", () => {
    expect(resolveSidebarFolderDrop(targets, key("other-project"), dataFolder)).toBeNull();
    expect(resolveSidebarFolderDrop(targets, key("child"), dataFolder)).toBeNull();
  });

  it("lights up the folder or project row a move lands in, also over one of its threads", () => {
    expect(resolveThreadListV2FolderDropHighlight(targets, key("loose-1"), key("in-ingest"))).toBe(
      threadFolderDropId("scope:a", "Data/Ingest"),
    );
    expect(resolveThreadListV2FolderDropHighlight(targets, key("loose-1"), dataFolder)).toBe(
      dataFolder,
    );
    expect(resolveThreadListV2FolderDropHighlight(targets, key("in-data"), key("loose-1"))).toBe(
      projectFolderDropId("scope:a"),
    );
    expect(
      resolveThreadListV2FolderDropHighlight(targets, key("in-data"), key("in-data-2")),
    ).toBeNull();
    expect(
      resolveThreadListV2FolderDropHighlight(targets, key("other-project"), dataFolder),
    ).toBeNull();
  });
});

describe("threadListV2RowAt", () => {
  const measured = [
    { id: "a", top: 100, height: 44 },
    { id: "b", top: 144, height: 60 },
  ];

  it("finds the row under a point, top edge included and bottom edge excluded", () => {
    expect(threadListV2RowAt(measured, 100)).toBe("a");
    expect(threadListV2RowAt(measured, 143.9)).toBe("a");
    expect(threadListV2RowAt(measured, 144)).toBe("b");
  });

  it("finds nothing above, below or between rows", () => {
    expect(threadListV2RowAt(measured, 99)).toBeNull();
    expect(threadListV2RowAt(measured, 204)).toBeNull();
    expect(
      threadListV2RowAt(
        [
          { id: "a", top: 0, height: 10 },
          { id: "b", top: 20, height: 10 },
        ],
        15,
      ),
    ).toBeNull();
  });
});

describe("buildThreadListV2ThreadFolderRowActions", () => {
  it("offers a new thread in the folder first, then rename and ungroup", () => {
    expect(
      buildThreadListV2ThreadFolderRowActions().map((action) => [
        action.id,
        action.title,
        action.image,
      ]),
    ).toEqual([
      ["new-thread-in-folder", "New thread in folder", "square.and.pencil"],
      ["rename-folder", "Rename folder", "pencil"],
      ["ungroup-folder", "Ungroup folder", "folder"],
    ]);
  });
});

describe("threadFolderNewThreadProject", () => {
  const refA = { environmentId, projectId: projectA };
  const refB = { environmentId, projectId: projectB };

  it("starts the thread in the project that holds the folder or one of its subfolders", () => {
    const threads = [
      thread("loose-a", { project: projectA }),
      thread("other-folder-a", { project: projectA, tags: ["folder:Ops"] }),
      thread("ingest-b", { project: projectB, tags: ["folder:Data/Ingest"] }),
    ];
    expect(threadFolderNewThreadProject([refA, refB], threads, "Data")).toEqual(refB);
    expect(threadFolderNewThreadProject([refA, refB], threads, "Data/Ingest")).toEqual(refB);
    expect(threadFolderNewThreadProject([refA, refB], threads, "Ops")).toEqual(refA);
  });

  it("falls back to the scope's first project, and to none without projects", () => {
    expect(threadFolderNewThreadProject([refA, refB], [], "Data")).toEqual(refA);
    expect(
      threadFolderNewThreadProject([], [thread("t", { tags: ["folder:Data"] })], "Data"),
    ).toBeNull();
  });
});
