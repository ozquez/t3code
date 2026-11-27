import { useEffect, useId, useState } from "react";
import { T, useGT } from "gt-react";
import { create } from "zustand";
import {
  MAX_THREAD_FOLDER_NAME_LENGTH,
  normalizeThreadFolderName,
} from "@t3tools/client-runtime/state/thread-folders";

import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Dialog,
  DialogPopup,
  DialogHeader,
  DialogTitle,
  DialogPanel,
  DialogFooter,
} from "./ui/dialog";

type FolderNameRequest = {
  readonly mode: "create" | "rename";
  readonly initialName: string;
  readonly resolve: (name: string | null) => void;
};
const useRequest = create<{ request: FolderNameRequest | null }>(() => ({ request: null }));

/** Asks for a sidebar folder name; resolves null when the dialog is dismissed. */
export function requestThreadFolderName(
  options: { readonly mode: "create" | "rename"; readonly initialName?: string } = {
    mode: "create",
  },
): Promise<string | null> {
  useRequest.getState().request?.resolve(null);
  return new Promise((resolve) =>
    useRequest.setState({
      request: { mode: options.mode, initialName: options.initialName ?? "", resolve },
    }),
  );
}

function finish(name: string | null) {
  const request = useRequest.getState().request;
  useRequest.setState({ request: null });
  request?.resolve(name);
}

export function ThreadFolderNameDialogHost() {
  const request = useRequest((state) => state.request);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- resolves any pending folder name request promise with null when the dialog host unmounts
  useEffect(() => () => finish(null), []);
  return request ? <ThreadFolderNameDialog request={request} /> : null;
}

function ThreadFolderNameDialog(props: { request: FolderNameRequest }) {
  const gt = useGT();
  const id = useId();
  const [name, setName] = useState(props.request.initialName);
  const [error, setError] = useState<string | null>(null);
  const isRename = props.request.mode === "rename";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogPopup className="sm:max-w-sm">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            const normalized = normalizeThreadFolderName(name);
            if (normalized === null) {
              setError(
                gt("Enter a folder name of 1 to {max} characters.", {
                  max: MAX_THREAD_FOLDER_NAME_LENGTH,
                }),
              );
              return;
            }
            finish(normalized);
          }}
        >
          <DialogHeader>
            <DialogTitle>{isRename ? <T>Rename folder</T> : <T>New folder</T>}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-name`}>
                <T>Folder name</T>
              </Label>
              <Input
                id={`${id}-name`}
                autoFocus
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                }}
              />
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => finish(null)}>
              <T>Cancel</T>
            </Button>
            <Button type="submit">{isRename ? <T>Rename</T> : <T>Create</T>}</Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
