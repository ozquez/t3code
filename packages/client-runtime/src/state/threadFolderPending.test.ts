import { describe, expect, it, vi } from "vite-plus/test";

import {
  forgetThreadFolder,
  hasPendingThreadFolders,
  readPendingThreadFolder,
  rememberThreadFolder,
  resolveThreadFolderPath,
  subscribePendingThreadFolders,
  takeCreatedThreadFolderMoves,
} from "./threadFolderPending.ts";

const keyOf = (thread: { key: string }) => thread.key;

describe("takeCreatedThreadFolderMoves", () => {
  it("moves the thread a folder row started once it exists, and keeps the folder until it lands", () => {
    rememberThreadFolder("env:new-1", "Data/Ingest");
    expect(takeCreatedThreadFolderMoves([{ key: "env:other", tags: [] }], keyOf)).toEqual([]);
    const created = { key: "env:new-1", tags: [] };
    expect(takeCreatedThreadFolderMoves([created], keyOf)).toEqual([
      { thread: created, folder: "Data/Ingest" },
    ]);
    // Sent once; the folder stays remembered until the tag shows on the thread.
    expect(takeCreatedThreadFolderMoves([created], keyOf)).toEqual([]);
    expect(readPendingThreadFolder("env:new-1")).toBe("Data/Ingest");
    expect(
      takeCreatedThreadFolderMoves([{ key: "env:new-1", tags: ["folder:Data/Ingest"] }], keyOf),
    ).toEqual([]);
    expect(readPendingThreadFolder("env:new-1")).toBeNull();
  });

  it("forgets a thread that is already in a folder without moving it", () => {
    rememberThreadFolder("env:new-2", "Data");
    expect(
      takeCreatedThreadFolderMoves([{ key: "env:new-2", tags: ["folder:Data"] }], keyOf),
    ).toEqual([]);
    expect(readPendingThreadFolder("env:new-2")).toBeNull();
  });

  it("forgets a folder when the same draft is started again outside folders", () => {
    rememberThreadFolder("env:new-3", "Data");
    forgetThreadFolder("env:new-3");
    expect(readPendingThreadFolder("env:new-3")).toBeNull();
    expect(takeCreatedThreadFolderMoves([{ key: "env:new-3", tags: [] }], keyOf)).toEqual([]);
  });

  it("tells subscribers when a remembered folder changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribePendingThreadFolders(listener);
    rememberThreadFolder("env:new-4", "Ops");
    forgetThreadFolder("env:new-4");
    unsubscribe();
    rememberThreadFolder("env:new-4", "Ops");
    expect(listener).toHaveBeenCalledTimes(2);
    forgetThreadFolder("env:new-4");
  });
});

describe("resolveThreadFolderPath", () => {
  it("shows the folder a thread is waiting to land in until it has a folder tag", () => {
    expect(resolveThreadFolderPath(undefined, "Data/Ingest")).toBe("Data/Ingest");
    expect(resolveThreadFolderPath([], "Data/Ingest")).toBe("Data/Ingest");
    expect(resolveThreadFolderPath(["folder:Ops"], "Data/Ingest")).toBe("Ops");
    expect(resolveThreadFolderPath(["folder:Ops"], null)).toBe("Ops");
    expect(resolveThreadFolderPath([], null)).toBeNull();
  });
});

describe("hasPendingThreadFolders", () => {
  it("is true while a started thread still waits to land in its folder", () => {
    expect(hasPendingThreadFolders()).toBe(false);
    rememberThreadFolder("env:new-5", "Data");
    expect(hasPendingThreadFolders()).toBe(true);
    takeCreatedThreadFolderMoves([{ key: "env:new-5", tags: ["folder:Data"] }], keyOf);
    expect(hasPendingThreadFolders()).toBe(false);
  });
});
