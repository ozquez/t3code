import { describe, expect, it } from "vite-plus/test";

import {
  groupThreadsByFolder,
  MAX_THREAD_FOLDER_NAME_LENGTH,
  normalizeThreadFolderName,
  planThreadFolderMove,
  threadFolderName,
  threadFolderNames,
  threadFolderTag,
} from "./threadFolders.ts";

const thread = (id: string, tags?: ReadonlyArray<string>) => ({ id, tags });

describe("threadFolderTag", () => {
  it("prefixes the folder name", () => {
    expect(threadFolderTag("Connectors")).toBe("folder:Connectors");
  });
});

describe("normalizeThreadFolderName", () => {
  it("trims and collapses inner whitespace", () => {
    expect(normalizeThreadFolderName("  Data   team ")).toBe("Data team");
  });

  it("rejects an empty name", () => {
    expect(normalizeThreadFolderName("   ")).toBeNull();
  });

  it("rejects a name whose tag would exceed the thread tag limit", () => {
    expect(normalizeThreadFolderName("a".repeat(MAX_THREAD_FOLDER_NAME_LENGTH))).toBe(
      "a".repeat(MAX_THREAD_FOLDER_NAME_LENGTH),
    );
    expect(normalizeThreadFolderName("a".repeat(MAX_THREAD_FOLDER_NAME_LENGTH + 1))).toBeNull();
    expect(threadFolderTag("a".repeat(MAX_THREAD_FOLDER_NAME_LENGTH))).toHaveLength(64);
  });
});

describe("threadFolderName", () => {
  it("reads the folder from the thread tags", () => {
    expect(threadFolderName(["pinned-note", "folder:Propays"])).toBe("Propays");
  });

  it("is null without a folder tag, an empty name, or tags", () => {
    expect(threadFolderName(["other"])).toBeNull();
    expect(threadFolderName(["folder:"])).toBeNull();
    expect(threadFolderName(undefined)).toBeNull();
  });
});

describe("planThreadFolderMove", () => {
  it("adds the target folder tag to a loose thread", () => {
    expect(planThreadFolderMove(["other"], "Connectors")).toEqual([
      { tag: "folder:Connectors", tagged: true },
    ]);
  });

  it("removes the old folder before adding the new one, keeping other tags", () => {
    expect(planThreadFolderMove(["other", "folder:Data"], "Propays")).toEqual([
      { tag: "folder:Data", tagged: false },
      { tag: "folder:Propays", tagged: true },
    ]);
  });

  it("removes every folder tag when moving out of folders", () => {
    expect(planThreadFolderMove(["folder:A", "x", "folder:B"], null)).toEqual([
      { tag: "folder:A", tagged: false },
      { tag: "folder:B", tagged: false },
    ]);
  });

  it("does nothing when the thread is already in the target folder", () => {
    expect(planThreadFolderMove(["folder:Data"], "Data")).toEqual([]);
    expect(planThreadFolderMove(undefined, null)).toEqual([]);
  });
});

describe("groupThreadsByFolder", () => {
  it("groups foldered threads by name and leaves the rest loose, keeping input order", () => {
    const threads = [
      thread("1", ["folder:Propays"]),
      thread("2"),
      thread("3", ["folder:connectors"]),
      thread("4", ["folder:Propays"]),
      thread("5", ["other"]),
    ];
    const result = groupThreadsByFolder(threads);
    expect(result.folders.map((folder) => folder.name)).toEqual(["connectors", "Propays"]);
    expect(result.folders[1]!.threads.map((t) => t.id)).toEqual(["1", "4"]);
    expect(result.loose.map((t) => t.id)).toEqual(["2", "5"]);
  });

  it("returns no folders when no thread has a folder tag", () => {
    const threads = [thread("1"), thread("2", [])];
    expect(groupThreadsByFolder(threads)).toEqual({ folders: [], loose: threads });
  });
});

describe("threadFolderNames", () => {
  it("lists each folder once, sorted case-insensitively", () => {
    expect(
      threadFolderNames([
        thread("1", ["folder:b"]),
        thread("2", ["folder:A"]),
        thread("3", ["folder:b"]),
        thread("4"),
      ]),
    ).toEqual(["A", "b"]);
  });
});
