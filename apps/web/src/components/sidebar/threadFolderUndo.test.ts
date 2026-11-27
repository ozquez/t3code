import { describe, expect, it } from "vite-plus/test";

import {
  combineThreadUndoClaims,
  planThreadFolderOrderRestore,
  planThreadFolderRestore,
} from "./threadFolderUndo";

describe("planThreadFolderRestore", () => {
  it("puts each thread back in the folder it had, grouped by that folder", () => {
    expect(
      planThreadFolderRestore([
        { thread: "a", before: ["folder:Data"] },
        { thread: "b", before: ["other"] },
        { thread: "c", before: ["folder:Data"] },
        { thread: "d", before: ["folder:Data/Ingest"] },
      ]),
    ).toEqual([
      { folder: "Data", threads: ["a", "c"] },
      { folder: null, threads: ["b"] },
      { folder: "Data/Ingest", threads: ["d"] },
    ]);
  });
});

describe("planThreadFolderOrderRestore", () => {
  it("restores the keys arranged threads had", () => {
    expect(
      planThreadFolderOrderRestore({
        previousOrder: ["a", "b", "c"],
        previousKeys: new Map([
          ["a", "f"],
          ["b", "m"],
          ["c", "t"],
        ]),
        writtenIds: ["b"],
      }),
    ).toEqual([{ id: "b", orderKey: "m" }]);
  });

  it("re-arranges the folder in its previous order when a written thread had no key", () => {
    const assignments = planThreadFolderOrderRestore({
      previousOrder: ["a", "b", "c"],
      previousKeys: new Map(),
      writtenIds: ["a", "b", "c"],
    });
    expect(assignments.map(({ id }) => id)).toEqual(["a", "b", "c"]);
    const [a, b, c] = assignments.map(({ orderKey }) => orderKey);
    expect(a! < b! && b! < c!).toBe(true);
  });
});

describe("combineThreadUndoClaims", () => {
  const claim = () => {
    let current = true;
    let finished = 0;
    return {
      isCurrent: () => current,
      finish: () => {
        finished += 1;
      },
      expire: () => {
        current = false;
      },
      finished: () => finished,
    };
  };

  it("stays current only while every thread's claim is current, and finishes them all", () => {
    const first = claim();
    const second = claim();
    const combined = combineThreadUndoClaims([first, second]);
    expect(combined.isCurrent()).toBe(true);
    second.expire();
    expect(combined.isCurrent()).toBe(false);
    combined.finish();
    expect([first.finished(), second.finished()]).toEqual([1, 1]);
  });
});
