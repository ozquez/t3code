import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

import { sanitizePreferences, type Preferences } from "./mobile-preferences";

describe("sanitizePreferences", () => {
  it("keeps the Sidebar folders switch and the collapsed folder rows", () => {
    expect(
      sanitizePreferences({
        sidebarFoldersEnabled: true,
        threadListCollapsedFolders: ["project:a", 3, "folder:a:Data"],
      } as unknown as Preferences),
    ).toEqual({
      sidebarFoldersEnabled: true,
      threadListCollapsedFolders: ["project:a", "folder:a:Data"],
    });
  });

  it("drops them when they have the wrong type", () => {
    expect(
      sanitizePreferences({
        sidebarFoldersEnabled: "yes",
        threadListCollapsedFolders: "project:a",
      } as unknown as Preferences),
    ).toEqual({});
  });
});
