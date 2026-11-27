import { describe, expect, it } from "vite-plus/test";

import { planThreadFolderReorder, threadFolderReorderShift } from "./threadFolderOrder";

describe("planThreadFolderReorder", () => {
  it("moves a thread down onto a later thread, landing after it", () => {
    const plan = planThreadFolderReorder({
      orderedKeys: ["a", "b", "c"],
      keysById: new Map([
        ["a", "f"],
        ["b", "m"],
        ["c", "t"],
      ]),
      movedKey: "a",
      overKey: "b",
    });
    expect(plan?.order).toEqual(["b", "a", "c"]);
    expect(plan?.assignments).toHaveLength(1);
    const [assignment] = plan!.assignments;
    expect(assignment!.id).toBe("a");
    expect(assignment!.orderKey > "m" && assignment!.orderKey < "t").toBe(true);
  });

  it("moves a thread up onto an earlier thread, landing before it", () => {
    const plan = planThreadFolderReorder({
      orderedKeys: ["a", "b", "c"],
      keysById: new Map([
        ["a", "f"],
        ["b", "m"],
        ["c", "t"],
      ]),
      movedKey: "c",
      overKey: "a",
    });
    expect(plan?.order).toEqual(["c", "a", "b"]);
    expect(plan?.assignments.map(({ id }) => id)).toEqual(["c"]);
    expect(plan!.assignments[0]!.orderKey < "f").toBe(true);
  });

  it("arranges the whole folder the first time, since unarranged threads have no key", () => {
    const plan = planThreadFolderReorder({
      orderedKeys: ["a", "b", "c"],
      keysById: new Map(),
      movedKey: "c",
      overKey: "b",
    });
    expect(plan?.order).toEqual(["a", "c", "b"]);
    const keys = new Map(plan!.assignments.map(({ id, orderKey }) => [id, orderKey]));
    expect([...keys.keys()].toSorted()).toEqual(["a", "b", "c"]);
    expect(keys.get("a")! < keys.get("c")! && keys.get("c")! < keys.get("b")!).toBe(true);
  });

  it("places a thread coming from another folder right above the thread it lands on", () => {
    const plan = planThreadFolderReorder({
      orderedKeys: ["a", "b"],
      keysById: new Map([
        ["a", "f"],
        ["b", "m"],
        ["x", "z"],
      ]),
      movedKey: "x",
      overKey: "b",
    });
    expect(plan?.order).toEqual(["a", "x", "b"]);
    expect(plan?.assignments.map(({ id }) => id)).toEqual(["x"]);
  });

  it("does nothing when the thread is dropped on itself or on an unknown row", () => {
    const input = { orderedKeys: ["a", "b"], keysById: new Map<string, string>() };
    expect(planThreadFolderReorder({ ...input, movedKey: "a", overKey: "a" })).toBeNull();
    expect(planThreadFolderReorder({ ...input, movedKey: "a", overKey: "z" })).toBeNull();
  });
});

describe("threadFolderReorderShift", () => {
  // Folder "A": a1, a2, a3 (36px rows, 1px apart); then folder "B": b1.
  const rect = (top: number) => ({ top, height: 36 });
  const rows = [
    { key: "a1", folder: "A", rect: rect(0) },
    { key: "a2", folder: "A", rect: rect(37) },
    { key: "a3", folder: "A", rect: rect(74) },
    { key: "b1", folder: "B", rect: rect(148) },
  ];
  const shifts = (active: string, over: string | null) =>
    rows.map(({ key, rect: itemRect }) =>
      threadFolderReorderShift({
        active: rows.find((row) => row.key === active)!,
        over: rows.find((row) => row.key === over) ?? null,
        item: { ...rows.find((row) => row.key === key)!, rect: itemRect },
        gap: 1,
      }),
    );

  it("slides the rows a dragged thread passes on its way down up by its height", () => {
    expect(shifts("a1", "a3")).toEqual([0, -37, -37, 0]);
  });

  it("slides the rows a dragged thread passes on its way up down by its height", () => {
    expect(shifts("a3", "a2")).toEqual([0, 37, 0, 0]);
  });

  it("holds every row still over its own place, another folder, or a folder row", () => {
    expect(shifts("a2", "a2")).toEqual([0, 0, 0, 0]);
    expect(shifts("a1", "b1")).toEqual([0, 0, 0, 0]);
    expect(shifts("a1", null)).toEqual([0, 0, 0, 0]);
  });
});
