import { describe, expect, it } from "vite-plus/test";

import { buildThreadNesting, flattenNestedThread, threadNestParentId } from "./threadNesting.ts";

type Thread = { readonly key: string; readonly parent: string | null };
const thread = (key: string, parent: string | null = null): Thread => ({ key, parent });
const keyOf = (t: Thread) => t.key;
const parentKeyOf = (t: Thread) => t.parent;

describe("threadNestParentId", () => {
  const lineage = { parentThreadId: null, relationshipToParent: null };
  it("nests a launched thread under its launcher and a fork under its source", () => {
    expect(threadNestParentId({ launchedFromThreadId: "launcher", lineage })).toBe("launcher");
    expect(
      threadNestParentId({
        launchedFromThreadId: "launcher",
        lineage: { parentThreadId: "source", relationshipToParent: "fork" },
      }),
    ).toBe("source");
  });

  it("leaves other threads, and subagents, at the top", () => {
    expect(threadNestParentId({ lineage })).toBeNull();
    expect(threadNestParentId({ launchedFromThreadId: null, lineage })).toBeNull();
    expect(
      threadNestParentId({
        lineage: { parentThreadId: "parent", relationshipToParent: "subagent" },
      }),
    ).toBeNull();
  });
});

describe("buildThreadNesting", () => {
  it("nests children under listed parents, recursively, keeping input order", () => {
    const nesting = buildThreadNesting(
      [thread("a"), thread("b", "a"), thread("c", "b"), thread("d", "a"), thread("e")],
      keyOf,
      parentKeyOf,
    );
    expect(nesting.roots.map(keyOf)).toEqual(["a", "e"]);
    expect(nesting.childrenByKey.get("a")?.map(keyOf)).toEqual(["b", "d"]);
    expect(nesting.childrenByKey.get("b")?.map(keyOf)).toEqual(["c"]);
  });

  it("keeps a thread at the top when its parent is not listed", () => {
    const nesting = buildThreadNesting([thread("b", "gone"), thread("c", "b")], keyOf, parentKeyOf);
    expect(nesting.roots.map(keyOf)).toEqual(["b"]);
    expect(nesting.childrenByKey.get("b")?.map(keyOf)).toEqual(["c"]);
  });

  it("lists threads whose parents point at each other at the top instead of losing them", () => {
    const nesting = buildThreadNesting([thread("x", "y"), thread("y", "x")], keyOf, parentKeyOf);
    expect(nesting.roots.map(keyOf)).toEqual(["x", "y"]);
    expect(nesting.childrenByKey.size).toBe(0);
  });
});

describe("flattenNestedThread", () => {
  const nesting = buildThreadNesting(
    [thread("a"), thread("b", "a"), thread("c", "b"), thread("d", "a")],
    keyOf,
    parentKeyOf,
  );
  const rows = (
    isCollapsed: (key: string) => boolean,
    keep: (t: Thread) => boolean = () => false,
  ) =>
    flattenNestedThread(nesting.roots[0]!, 1, nesting, {
      keyOf,
      isCollapsed,
      keepWhenCollapsed: keep,
    }).map((row) => [row.thread.key, row.depth, row.childCount, row.collapsed]);

  it("names the thread each nested row lists under", () => {
    expect(
      flattenNestedThread(nesting.roots[0]!, 0, nesting, {
        keyOf,
        isCollapsed: () => false,
        keepWhenCollapsed: () => false,
      }).map((row) => [row.thread.key, row.parent?.key ?? null]),
    ).toEqual([
      ["a", null],
      ["b", "a"],
      ["c", "b"],
      ["d", "a"],
    ]);
  });

  it("lists a thread, then its children one level deeper, with descendant counts", () => {
    expect(rows(() => false)).toEqual([
      ["a", 1, 3, false],
      ["b", 2, 1, false],
      ["c", 3, 0, false],
      ["d", 2, 0, false],
    ]);
  });

  it("hides a collapsed thread's children but keeps the open one under it", () => {
    expect(rows((key) => key === "a")).toEqual([["a", 1, 3, true]]);
    expect(
      rows(
        (key) => key === "a",
        (t) => t.key === "c",
      ),
    ).toEqual([
      ["a", 1, 3, true],
      ["c", 2, 0, false],
    ]);
  });
});
