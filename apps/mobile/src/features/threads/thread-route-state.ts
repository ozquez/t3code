import { threadFolderLabel } from "@t3tools/client-runtime/state/thread-folders";

export type NewTaskDraftRouteParams = {
  readonly requestId?: string;
  readonly environmentId?: string | string[];
  readonly projectId?: string | string[];
  readonly branch?: string | null;
  readonly worktreePath?: string | null;
  readonly title?: string | string[];
  readonly cloning?: string | string[];
  readonly draftId?: string | string[];
  readonly incomingShareId?: string | string[];
  /** The sidebar folder (`folder:<path>` tag path) the thread lands in once created. */
  readonly folder?: string;
};

export function isDraftThreadRoute(
  route:
    | {
        readonly name: string;
        readonly params?: object;
      }
    | undefined,
) {
  return (
    route?.name === "Thread" && Boolean((route.params as { draft?: unknown } | undefined)?.draft)
  );
}

export function submittedThreadParams(environmentId: string, threadId: string) {
  return { draft: undefined, environmentId, threadId };
}

export function draftRouteIdentity(draft: NewTaskDraftRouteParams): string {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return JSON.stringify([
    draft.requestId,
    first(draft.draftId),
    first(draft.environmentId),
    first(draft.projectId),
    draft.branch ?? null,
    draft.worktreePath ?? null,
    first(draft.incomingShareId),
    draft.folder ?? null,
  ]);
}

/**
 * The folder a draft started from a folder row lands in, while the draft still targets the
 * project it was started in; a draft moved to another project lands outside folders.
 */
export function draftRouteFolder(
  draft: Pick<NewTaskDraftRouteParams, "folder" | "environmentId" | "projectId">,
  selectedProject: { readonly environmentId: string; readonly id: string } | null,
): string | null {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  if (draft.folder === undefined || selectedProject === null) return null;
  return selectedProject.environmentId === first(draft.environmentId) &&
    selectedProject.id === first(draft.projectId)
    ? draft.folder
    : null;
}

/** A draft's header subtitle: its project and folder path when started from a folder row. */
export function draftThreadHeaderSubtitle(projectTitle: string, folder: string | null): string {
  return folder === null ? "" : `${projectTitle} · ${threadFolderLabel(folder)}`;
}
