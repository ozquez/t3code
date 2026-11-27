import {
  joinThreadFolderPath,
  threadFolderName,
  threadFolderNames,
} from "@t3tools/client-runtime/state/thread-folders";

type TaggedThread = { readonly tags?: ReadonlyArray<string> | null | undefined };

/** The "Move to folder" submenu state of `thread`, from the threads of its project. */
export function threadFolderMenuState(
  thread: TaggedThread,
  projectThreads: ReadonlyArray<TaggedThread>,
): { readonly names: ReadonlyArray<string>; readonly current: string | null } {
  return { names: threadFolderNames(projectThreads), current: threadFolderName(thread.tags) };
}

/**
 * Runs a "Move to folder" submenu action, shared by the sidebar and the chat header menus.
 * Returns false for any other action, which the caller handles.
 */
export async function runThreadFolderMenuAction<T extends TaggedThread>(
  action: string,
  thread: T,
  deps: {
    /** Asks for a folder name; null when dismissed. */
    readonly requestName: (options: {
      readonly mode: "create";
      readonly parent?: string | null;
    }) => Promise<string | null>;
    readonly move: (threads: ReadonlyArray<T>, folder: string | null) => Promise<unknown>;
  },
): Promise<boolean> {
  if (action.startsWith("folder-move:")) {
    await deps.move([thread], action.slice("folder-move:".length));
    return true;
  }
  switch (action) {
    case "folder-remove":
      await deps.move([thread], null);
      return true;
    case "folder-new": {
      const name = await deps.requestName({ mode: "create" });
      if (name !== null) await deps.move([thread], name);
      return true;
    }
    case "folder-new-sub": {
      const parent = threadFolderName(thread.tags);
      if (parent === null) return true;
      const name = await deps.requestName({ mode: "create", parent });
      if (name !== null) await deps.move([thread], joinThreadFolderPath(parent, name));
      return true;
    }
    default:
      return false;
  }
}
