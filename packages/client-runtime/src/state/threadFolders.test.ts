import { describe, expect, it } from "vite-plus/test";

import {
  buildThreadFolderTree,
  flattenThreadFolderTree,
  joinThreadFolderPath,
  MAX_THREAD_FOLDER_NAME_LENGTH,
  normalizeThreadFolderName,
  planThreadFolderMove,
  planThreadFolderRebase,
  threadFolderLabel,
  threadFolderName,
  threadFolderNameMaxLength,
  threadFolderNames,
  threadFolderParent,
  threadFolderSegments,
  threadFolderSubtreeSuffixLength,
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

  it("rejects a name with a path separator", () => {
    expect(normalizeThreadFolderName("Data/Ingest")).toBeNull();
  });

  it("counts the parent path and the longest subfolder suffix toward the tag limit", () => {
    const parent = "Data";
    const room = MAX_THREAD_FOLDER_NAME_LENGTH - "Data/".length - "/Raw".length;
    expect(threadFolderNameMaxLength(parent, "/Raw".length)).toBe(room);
    expect(normalizeThreadFolderName("a".repeat(room), parent, "/Raw".length)).toBe(
      "a".repeat(room),
    );
    expect(normalizeThreadFolderName("a".repeat(room + 1), parent, "/Raw".length)).toBeNull();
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

describe("buildThreadFolderTree", () => {
  it("groups single-level folders by name and leaves the rest loose, keeping input order", () => {
    const threads = [
      thread("1", ["folder:Propays"]),
      thread("2"),
      thread("3", ["folder:connectors"]),
      thread("4", ["folder:Propays"]),
      thread("5", ["other"]),
    ];
    const result = buildThreadFolderTree(threads);
    expect(result.folders.map((folder) => folder.name)).toEqual(["connectors", "Propays"]);
    expect(result.folders[1]!.threads.map((t) => t.id)).toEqual(["1", "4"]);
    expect(result.folders[1]!.folders).toEqual([]);
    expect(result.loose.map((t) => t.id)).toEqual(["2", "5"]);
  });

  it("returns no folders when no thread has a folder tag", () => {
    const threads = [thread("1"), thread("2", [])];
    expect(buildThreadFolderTree(threads)).toEqual({ folders: [], loose: threads });
  });

  it("nests subfolders under their parent, creating parents that hold no thread", () => {
    const threads = [
      thread("1", ["folder:Data/Ingest"]),
      thread("2", ["folder:Data"]),
      thread("3", ["folder:Ops/Deploy/Prod"]),
      thread("4", ["folder:Data/Clean"]),
    ];
    const { folders } = buildThreadFolderTree(threads);
    expect(folders.map((folder) => [folder.path, folder.depth])).toEqual([
      ["Data", 0],
      ["Ops", 0],
    ]);
    const data = folders[0]!;
    expect(data.threads.map((t) => t.id)).toEqual(["2"]);
    expect(data.folders.map((folder) => [folder.path, folder.name, folder.depth])).toEqual([
      ["Data/Clean", "Clean", 1],
      ["Data/Ingest", "Ingest", 1],
    ]);
    const ops = folders[1]!;
    expect(ops.threads).toEqual([]);
    expect(ops.folders[0]!.folders[0]!.path).toBe("Ops/Deploy/Prod");
    expect(ops.folders[0]!.folders[0]!.threads.map((t) => t.id)).toEqual(["3"]);
  });

  it("orders each folder's own threads with the given sort", () => {
    const threads = [
      thread("1", ["folder:A"]),
      thread("2", ["folder:A"]),
      thread("3", ["folder:A/B"]),
      thread("4"),
      thread("5"),
    ];
    const { folders, loose } = buildThreadFolderTree(threads, (members) => [...members].reverse());
    expect(folders[0]!.threads.map((t) => t.id)).toEqual(["2", "1"]);
    expect(loose.map((t) => t.id)).toEqual(["4", "5"]);
  });
});

describe("flattenThreadFolderTree", () => {
  const threads = [
    thread("1", ["folder:Data"]),
    thread("2", ["folder:Data/Ingest"]),
    thread("3", ["folder:Data/Ingest"]),
    thread("4", ["folder:Ops"]),
  ];
  const tree = buildThreadFolderTree(threads);
  const describeRows = (
    rows: ReturnType<typeof flattenThreadFolderTree<(typeof threads)[number]>>,
  ) =>
    rows.map((row) =>
      row.kind === "folder"
        ? `${"  ".repeat(row.depth)}[${row.path}${row.collapsed ? " +" + row.threadCount : ""}]`
        : `${"  ".repeat(row.depth)}${row.thread.id} in ${row.folder}`,
    );

  it("lists each folder's subfolders before its own threads, indented by depth", () => {
    expect(
      describeRows(
        flattenThreadFolderTree(tree.folders, {
          isCollapsed: () => false,
          keepWhenCollapsed: () => false,
        }),
      ),
    ).toEqual([
      "[Data]",
      "  [Data/Ingest]",
      "    2 in Data/Ingest",
      "    3 in Data/Ingest",
      "  1 in Data",
      "[Ops]",
      "  4 in Ops",
    ]);
  });

  it("hides a collapsed folder's subtree but keeps the open thread under it", () => {
    expect(
      describeRows(
        flattenThreadFolderTree(tree.folders, {
          isCollapsed: (path) => path === "Data",
          keepWhenCollapsed: (row) => row.id === "3",
        }),
      ),
    ).toEqual(["[Data +3]", "  3 in Data", "[Ops]", "  4 in Ops"]);
  });
});

describe("folder paths", () => {
  it("joins, splits and labels paths", () => {
    expect(joinThreadFolderPath(null, "Data")).toBe("Data");
    expect(joinThreadFolderPath("Data", "Ingest")).toBe("Data/Ingest");
    expect(threadFolderSegments("Data/Ingest")).toEqual(["Data", "Ingest"]);
    expect(threadFolderParent("Data/Ingest")).toBe("Data");
    expect(threadFolderParent("Data")).toBeNull();
    expect(threadFolderLabel("Data/Ingest")).toBe("Data / Ingest");
  });

  it("reads a nested folder path from the tags, ignoring empty segments", () => {
    expect(threadFolderName(["folder:Data/Ingest"])).toBe("Data/Ingest");
    expect(threadFolderName(["folder:/Data//Ingest/"])).toBe("Data/Ingest");
    expect(threadFolderName(["folder:/"])).toBeNull();
  });
});

describe("planThreadFolderRebase", () => {
  const threads = [
    thread("1", ["folder:Data"]),
    thread("2", ["folder:Data/Ingest"]),
    thread("3", ["folder:Data/Ingest/Raw"]),
    thread("4", ["folder:Database"]),
    thread("5", ["folder:Ops"]),
    thread("6"),
  ];
  const summarize = (plan: ReturnType<typeof planThreadFolderRebase<(typeof threads)[number]>>) =>
    plan?.map((move) => [move.folder, move.threads.map((t) => t.id)]);

  it("renames a folder for its threads and every subfolder, leaving look-alike names alone", () => {
    expect(summarize(planThreadFolderRebase(threads, "Data", "Sets"))).toEqual([
      ["Sets", ["1"]],
      ["Sets/Ingest", ["2"]],
      ["Sets/Ingest/Raw", ["3"]],
    ]);
  });

  it("renames a subfolder in place", () => {
    expect(summarize(planThreadFolderRebase(threads, "Data/Ingest", "Data/Load"))).toEqual([
      ["Data/Load", ["2"]],
      ["Data/Load/Raw", ["3"]],
    ]);
  });

  it("ungroups a subfolder into its parent, which also adopts its subfolders", () => {
    expect(summarize(planThreadFolderRebase(threads, "Data/Ingest", "Data"))).toEqual([
      ["Data", ["2"]],
      ["Data/Raw", ["3"]],
    ]);
  });

  it("ungroups a top-level folder out of folders, lifting its subfolders to the top", () => {
    expect(summarize(planThreadFolderRebase(threads, "Ops", null))).toEqual([[null, ["5"]]]);
    expect(summarize(planThreadFolderRebase(threads, "Data", null))).toEqual([
      [null, ["1"]],
      ["Ingest", ["2"]],
      ["Ingest/Raw", ["3"]],
    ]);
  });

  it("measures the longest subfolder path a folder carries", () => {
    expect(threadFolderSubtreeSuffixLength(threads, "Data")).toBe("/Ingest/Raw".length);
    expect(threadFolderSubtreeSuffixLength(threads, "Ops")).toBe(0);
  });

  it("refuses a rename that would push a subfolder tag past the tag limit", () => {
    const long = "x".repeat(MAX_THREAD_FOLDER_NAME_LENGTH - "Sets/Ingest/Raw".length + 1);
    expect(planThreadFolderRebase(threads, "Data", `Sets${long}`)).toBeNull();
  });
});

describe("threadFolderNames", () => {
  it("lists every folder path, parents before their subfolders", () => {
    expect(
      threadFolderNames([
        thread("1", ["folder:Ops/Deploy"]),
        thread("2", ["folder:Data/Ingest"]),
        thread("3", ["folder:Data"]),
        thread("4", ["folder:Data Lake"]),
      ]),
    ).toEqual(["Data", "Data/Ingest", "Data Lake", "Ops", "Ops/Deploy"]);
  });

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
