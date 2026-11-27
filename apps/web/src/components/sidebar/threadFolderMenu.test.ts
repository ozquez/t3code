import { describe, expect, it } from "vite-plus/test";

import { runThreadFolderMenuAction, threadFolderMenuState } from "./threadFolderMenu";

type Thread = { readonly id: string; readonly tags?: ReadonlyArray<string> };

const harness = (answer: string | null) => {
  const moves: Array<[string[], string | null]> = [];
  const requests: Array<string | null> = [];
  return {
    moves,
    requests,
    deps: {
      requestName: async (options: { readonly parent?: string | null }) => {
        requests.push(options.parent ?? null);
        return answer;
      },
      move: async (threads: ReadonlyArray<Thread>, folder: string | null) => {
        moves.push([threads.map((thread) => thread.id), folder]);
      },
    },
  };
};

describe("threadFolderMenuState", () => {
  it("lists the project's folder paths and the thread's current folder", () => {
    const thread = { id: "t1", tags: ["folder:Data/Ingest"] };
    expect(threadFolderMenuState(thread, [thread, { id: "t2", tags: ["folder:Ops"] }])).toEqual({
      names: ["Data", "Data/Ingest", "Ops"],
      current: "Data/Ingest",
    });
  });
});

describe("runThreadFolderMenuAction", () => {
  const thread: Thread = { id: "t1", tags: ["folder:Data"] };

  it("moves the thread into an existing folder", async () => {
    const { moves, deps } = harness(null);
    expect(await runThreadFolderMenuAction("folder-move:Ops/Deploy", thread, deps)).toBe(true);
    expect(moves).toEqual([[["t1"], "Ops/Deploy"]]);
  });

  it("creates a top-level folder from the asked name", async () => {
    const { moves, requests, deps } = harness("Research");
    expect(await runThreadFolderMenuAction("folder-new", thread, deps)).toBe(true);
    expect(requests).toEqual([null]);
    expect(moves).toEqual([[["t1"], "Research"]]);
  });

  it("creates a subfolder of the thread's current folder", async () => {
    const { moves, requests, deps } = harness("Ingest");
    expect(await runThreadFolderMenuAction("folder-new-sub", thread, deps)).toBe(true);
    expect(requests).toEqual(["Data"]);
    expect(moves).toEqual([[["t1"], "Data/Ingest"]]);
  });

  it("takes the thread out of its folder", async () => {
    const { moves, deps } = harness(null);
    expect(await runThreadFolderMenuAction("folder-remove", thread, deps)).toBe(true);
    expect(moves).toEqual([[["t1"], null]]);
  });

  it("moves nothing when the name dialog is dismissed", async () => {
    const { moves, deps } = harness(null);
    expect(await runThreadFolderMenuAction("folder-new", thread, deps)).toBe(true);
    expect(moves).toEqual([]);
  });

  it("leaves other actions to the caller", async () => {
    const { moves, requests, deps } = harness("x");
    expect(await runThreadFolderMenuAction("pin", thread, deps)).toBe(false);
    expect(moves).toEqual([]);
    expect(requests).toEqual([]);
  });
});
