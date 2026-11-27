import { useSyncExternalStore } from "react";
import {
  readPendingThreadFolder,
  subscribePendingThreadFolders,
} from "@t3tools/client-runtime/state/thread-folder-pending";

/** The folder the thread was started in and is waiting to land in, if any. */
export function usePendingThreadFolder(threadKey: string): string | null {
  return useSyncExternalStore(subscribePendingThreadFolders, () =>
    readPendingThreadFolder(threadKey),
  );
}
