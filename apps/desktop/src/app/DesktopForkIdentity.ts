import forkIdentity from "../../fork-identity.json" with { type: "json" };

/**
 * This fork's desktop identity (apps/desktop/fork-identity.json, also read by the artifact
 * build), so it runs beside the official app without sharing its app id, T3 home, Electron
 * profile, link scheme or update feed. Upstream syncs keep the few readers of DESKTOP_IDENTITY.
 */
export const DESKTOP_FORK_IDENTITY = forkIdentity;

const UPSTREAM_IDENTITY = {
  productName: "T3 Code",
  appId: "com.t3tools.t3code",
  developmentAppId: "com.t3tools.t3code.dev",
  homeDirectoryName: ".t3",
  userDataDirectoryName: "t3code-v2",
  developmentUserDataDirectoryName: "t3code-dev",
  urlScheme: "t3code",
  artifactBaseName: "T3-Code",
} as const;

// Set by the desktop pack (vite.config.ts), so built apps use the fork identity while tests,
// which run the sources unbundled, keep upstream's.
declare const __T3CODE_FORK_IDENTITY__: boolean | undefined;

export const isDesktopForkBuild =
  typeof __T3CODE_FORK_IDENTITY__ !== "undefined" && __T3CODE_FORK_IDENTITY__ === true;

export const DESKTOP_IDENTITY: {
  readonly [Key in keyof typeof UPSTREAM_IDENTITY]: string;
} = isDesktopForkBuild ? DESKTOP_FORK_IDENTITY : UPSTREAM_IDENTITY;
