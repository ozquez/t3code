import { describe, expect, it } from "vite-plus/test";

import { rememberThreadFolder, takeCreatedThreadFolderMoves } from "./threadFolderPending";

const keyOf = (thread: { key: string }) => thread.key;

describe("takeCreatedThreadFolderMoves", () => {
  it("waits for the thread a folder row started, then moves it into that folder once", () => {
    rememberThreadFolder("env:new-1", "Data/Ingest");
    expect(takeCreatedThreadFolderMoves([{ key: "env:other", tags: [] }], keyOf)).toEqual([]);
    const created = { key: "env:new-1", tags: [] };
    expect(takeCreatedThreadFolderMoves([created], keyOf)).toEqual([
      { thread: created, folder: "Data/Ingest" },
    ]);
    expect(takeCreatedThreadFolderMoves([created], keyOf)).toEqual([]);
  });

  it("forgets a thread that is already in the folder without moving it", () => {
    rememberThreadFolder("env:new-2", "Data");
    expect(
      takeCreatedThreadFolderMoves([{ key: "env:new-2", tags: ["folder:Data"] }], keyOf),
    ).toEqual([]);
    expect(takeCreatedThreadFolderMoves([{ key: "env:new-2", tags: [] }], keyOf)).toEqual([]);
  });
});
