import { describe, expect, it } from "vite-plus/test";

import { planThreadFolderReorder } from "./threadFolderOrder";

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
