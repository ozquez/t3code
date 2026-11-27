import { describe, expect, it } from "vite-plus/test";

import {
  buildSidebarFolderDropTargets,
  projectFolderDropId,
  resolveSidebarFolderDrop,
  threadFolderDropId,
} from "./threadFolderDrop.ts";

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
    ).toEqual({ kind: "move", folder: "Propays", overThreadKey: null });
  });

  it("moves a thread into the folder of the thread it is dropped on, at that thread", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", "t3")).toEqual({
      kind: "move",
      folder: "Propays",
      overThreadKey: "t3",
    });
  });

  it("reorders a thread dropped on another thread of its folder", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", "t2")).toEqual({
      kind: "reorder",
      folder: "Connectors",
      overThreadKey: "t2",
    });
  });

  it("moves a thread into a subfolder, or from a subfolder up into its parent", () => {
    expect(
      resolveSidebarFolderDrop(targets, "t3", threadFolderDropId("env:protiv", "Propays/Ingest")),
    ).toEqual({ kind: "move", folder: "Propays/Ingest", overThreadKey: null });
    expect(resolveSidebarFolderDrop(targets, "t1", "t5")).toEqual({
      kind: "move",
      folder: "Propays/Ingest",
      overThreadKey: "t5",
    });
    expect(
      resolveSidebarFolderDrop(targets, "t5", threadFolderDropId("env:protiv", "Propays")),
    ).toEqual({ kind: "move", folder: "Propays", overThreadKey: null });
    expect(resolveSidebarFolderDrop(targets, "t5", "t3")).toEqual({
      kind: "move",
      folder: "Propays",
      overThreadKey: "t3",
    });
    expect(resolveSidebarFolderDrop(targets, "t5", projectFolderDropId("env:protiv"))).toEqual({
      kind: "move",
      folder: null,
      overThreadKey: null,
    });
  });

  it("takes a thread out of its folder when dropped on its project or a loose thread", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", projectFolderDropId("env:protiv"))).toEqual({
      kind: "move",
      folder: null,
      overThreadKey: null,
    });
    // Loose threads keep their recency order, so a drop on one only leaves the folder.
    expect(resolveSidebarFolderDrop(targets, "t1", "t4")).toEqual({
      kind: "move",
      folder: null,
      overThreadKey: null,
    });
  });

  it("does nothing on its own row or folder, among loose threads, across projects, or for unknown rows", () => {
    expect(resolveSidebarFolderDrop(targets, "t1", "t1")).toBeNull();
    expect(
      resolveSidebarFolderDrop(targets, "t1", threadFolderDropId("env:protiv", "Connectors")),
    ).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "t4", projectFolderDropId("env:protiv"))).toBeNull();
    expect(
      resolveSidebarFolderDrop(targets, "t4", threadFolderDropId("env:personal", "Connectors")),
    ).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "pinned-thread", "t3")).toBeNull();
    expect(resolveSidebarFolderDrop(targets, "t4", "unknown")).toBeNull();
  });
});
