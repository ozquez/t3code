import { describe, expect, it } from "vite-plus/test";

import {
  DESKTOP_FORK_IDENTITY,
  DESKTOP_IDENTITY,
  isDesktopForkBuild,
} from "./DesktopForkIdentity.ts";

describe("DesktopForkIdentity", () => {
  it("keeps the fork apart from the official app's id, data, profile and link scheme", () => {
    expect(DESKTOP_FORK_IDENTITY).toMatchObject({
      productName: "T3 Code - ME",
      appId: "dev.ozquez.t3code-me",
      homeDirectoryName: ".t3-me",
      userDataDirectoryName: "t3code-me",
      urlScheme: "t3code-me",
    });
  });

  it("uses upstream's identity outside a packed fork build, as in these tests", () => {
    expect(isDesktopForkBuild).toBe(false);
    expect(DESKTOP_IDENTITY).toMatchObject({
      appId: "com.t3tools.t3code",
      homeDirectoryName: ".t3",
      userDataDirectoryName: "t3code-v2",
    });
  });
});
