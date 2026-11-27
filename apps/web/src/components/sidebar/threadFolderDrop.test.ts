import { describe, expect, it } from "vite-plus/test";

import {
  buildSidebarFolderDropTargets,
  projectFolderDropId,
  resolveSidebarFolderDrop,
  threadFolderDropId,
} from "./threadFolderDrop";

const folders = [
  {
    group: { projectKey: "env:protiv" },
    threadFolders: [
      { path: "Connectors", allThreads: [{ key: "t1" }, { key: "t2" }] },
      { path: "Propays", allThreads: [{ key: "t3" }] },
      { path: "Propays/Ingest", allThreads: [{ key: "t5" }] },
    ],
    threads: [{ key: "t4" }],
  },
  {
    group: { projectKey: "env:personal" },
    threadFolders: [{ path: "Connectors", allThreads: [{ key: "p1" }] }],
    threads: [{ key: "p2" }],
  },
];
const targets = buildSidebarFolderDropTargets(folders, (thread) => thread.key);

describe("resolveSidebarFolderDrop", () => {
  it("moves a thread into the folder it is dropped on", () => {
    expect(
      resolveSidebarFolderDrop(targets, "t4", threadFolderDropId("env:protiv", "Propays")),
    ).toEqual({ folder: "Propays" });
  });

  it("moves a thread into the folder of the thread it is dropped on", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", "t3")).toEqual({ folder: "Propays" });
  });

  it("moves a thread into a subfolder, or from a subfolder up into its parent", () => {
    expect(
      resolveSidebarFolderDrop(targets, "t3", threadFolderDropId("env:protiv", "Propays/Ingest")),
    ).toEqual({ folder: "Propays/Ingest" });
    expect(resolveSidebarFolderDrop(targets, "t1", "t5")).toEqual({ folder: "Propays/Ingest" });
    expect(
      resolveSidebarFolderDrop(targets, "t5", threadFolderDropId("env:protiv", "Propays")),
    ).toEqual({ folder: "Propays" });
    expect(resolveSidebarFolderDrop(targets, "t5", "t3")).toEqual({ folder: "Propays" });
    expect(resolveSidebarFolderDrop(targets, "t5", projectFolderDropId("env:protiv"))).toEqual({
      folder: null,
    });
  });

  it("takes a thread out of its folder when dropped on its project or a loose thread", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", projectFolderDropId("env:protiv"))).toEqual({
      folder: null,
    });
    expect(resolveSidebarFolderDrop(targets, "t1", "t4")).toEqual({ folder: null });
  });

  it("does nothing within the same folder, across projects, or for unknown rows", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", "t2")).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "t4", projectFolderDropId("env:protiv"))).toBeNull();
    expect(
      resolveSidebarFolderDrop(targets, "t4", threadFolderDropId("env:personal", "Connectors")),
    ).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "pinned-thread", "t3")).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "t4", "unknown")).toBeNull();
  });
});
