# T3 Code - ME

This fork adds sidebar folders to T3 Code and ships as its own desktop app, **T3 Code - ME**, beside
the official one. This page covers how to build it, install it on a Mac and an iPhone, and reach the
Mac from the phone.

## What the fork changes

- **Sidebar folders** (web and mobile): folders, subfolders, child threads, drag and drop, ordering,
  undo, and "New thread in folder". Turn it on in **Settings → Labs → Sidebar folders**
  (`sidebarFoldersEnabled`).
- **Separate desktop identity**, set in `apps/desktop/fork-identity.json` and applied only to packed
  builds:

  | Field        | Official             | Fork                   |
  | ------------ | -------------------- | ---------------------- |
  | Product name | T3 Code              | T3 Code - ME           |
  | Bundle id    | `com.t3tools.t3code` | `dev.ozquez.t3code-me` |
  | T3 home      | `~/.t3`              | `~/.t3-me`             |
  | Link scheme  | `t3code://`          | `t3code-me://`         |
  | Update feed  | yes                  | none                   |

  The fork keeps its own data and profile, and an official update never replaces it. Its renderer
  still loads from
  `t3code://app`, the origin T3's sign-in service allows, so signing in from the desktop app works.

## Prerequisites

- macOS with Xcode up to date (Xcode 27.2 or later on macOS 27). An older Xcode cannot build for
  the current macOS SDK or install on iOS 27.
- Node through vite-plus: `. ~/.config/vite-plus/env`, then prefix commands with
  `vp env exec --node 26.13.1 --`.
- CocoaPods for iOS. Run it with a UTF-8 locale (`LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`) or
  `pod install` crashes with `Unicode Normalization not appropriate for ASCII-8BIT`.

## Public configuration (`.env`)

T3 Connect and cloud sign-in only exist in builds that embed T3's public configuration. The repo
ships it in `.env.example`; copy it once:

```bash
cp .env.example .env   # gitignored
```

Builds read `.env` at build time (desktop renderer, bundled server, and mobile). Without it the app
works, but T3 Connect commands and cloud sign-in are hidden.

## Desktop app

Build the DMG:

```bash
. ~/.config/vite-plus/env
export SDKROOT=$(xcrun --sdk macosx --show-sdk-path)
vp env exec --node 26.13.1 -- vp run dist:desktop:dmg
```

The installer lands in `release/T3-Code-ME-<version>-arm64.dmg`. Drag the app to Applications. It is
unsigned, so open it the first time with **right-click → Open**.

## iPhone app (free Apple ID, no paid developer account)

The mobile app has a reduced "Personal Team" build for free Apple IDs: no widgets, share extension,
push notifications, Sign in with Apple, or universal links.

### One-time setup

1. Xcode → **Settings → Apple Accounts**: sign in with your Apple ID. Open the account, select the
   **(Personal Team)**, then **Manage Certificates… → + → Apple Development**.
2. If `security find-identity -v -p codesigning` reports `0 valid identities`, the Apple WWDR G3
   intermediate certificate is missing. Install it:

   ```bash
   curl -fsSLO https://www.apple.com/certificateauthority/AppleWWDRCAG3.cer
   security import AppleWWDRCAG3.cer -k ~/Library/Keychains/login.keychain-db
   ```

3. Find your team id (the certificate's organizational unit):

   ```bash
   security find-certificate -c "Apple Development" -p \
     | openssl x509 -noout -subject -nameopt multiline | grep organizationalUnitName
   ```

4. Connect the iPhone by cable, tap **Trust This Computer**, and enable **Settings → Privacy &
   Security → Developer Mode**. Get its id with `xcrun devicectl list devices`.

### Build and install

```bash
. ~/.config/vite-plus/env
cd apps/mobile
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 EXPO_NO_GIT_STATUS=1 CI=1 APP_VARIANT=production \
  T3CODE_IOS_PERSONAL_TEAM=1 T3CODE_IOS_PERSONAL_TEAM_BUNDLE_ID=dev.ozquez.t3code-me.mobile
TEAM_ID=<your team id>
DEVICE_ID=<your iPhone id>
DERIVED=~/Library/Developer/Xcode/DerivedData/T3Code-ME-personal  # keep build output out of the repo

vp env exec --node 26.13.1 -- npx expo prebuild --clean --platform ios
cd ios
vp env exec --node 26.13.1 -- xcodebuild -workspace T3Code.xcworkspace -scheme T3Code \
  -configuration Release -destination "id=$DEVICE_ID" -derivedDataPath "$DERIVED" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM=$TEAM_ID CODE_SIGN_STYLE=Automatic build
xcrun devicectl device install app --device "$DEVICE_ID" \
  "$DERIVED/Build/Products/Release-iphoneos/T3Code.app"
```

Keep `-derivedDataPath` outside `apps/mobile`: the mobile test suite scans that folder and fails on
the Swift packages checked out there.

The first launch fails until you trust the certificate on the phone: **Settings → General → VPN &
Device Management → your Apple ID → Trust**.

### Every 7 days

A free Apple ID signs the app for 7 days. When it stops opening, connect the iPhone and run the
`xcodebuild` and `devicectl` steps again. The `prebuild` step is needed only after native changes.

## Connecting the iPhone to the Mac

The phone app is only a client. Threads, agents, repos, and provider sign-ins live in the server
inside T3 Code - ME on the Mac, so the Mac must be on with the app open.

### Recommended: address and code over Tailscale

1. In T3 Code - ME, open **Settings → Connections** and turn on **Enable network access**. The
   server then listens on all interfaces (port `3774` here; check with
   `lsof -nP -iTCP -sTCP:LISTEN | grep '^T3'`).
2. Install Tailscale on the Mac and the iPhone with the same account. Get the Mac's address with
   `/Applications/Tailscale.app/Contents/MacOS/Tailscale ip -4`.
3. In **Settings → Connections**, create a pairing link.
4. On the iPhone, with Tailscale on, open the new connection screen and enter **Address**
   `<mac tailscale ip>:3774` and the pairing **Code**, or scan the QR code.

On the same Wi-Fi, the Mac's LAN address (`ipconfig getifaddr en0`) works without Tailscale.

### Why not T3 Connect on the phone

T3 Connect works on the Mac: `connect status` reports the tunnel reachable. The phone cannot sign
in, because the Clerk iOS SDK sends `<bundle id>://callback` as its redirect URL, and T3's Clerk
instance only allows the official apps' bundle ids. The error reads "The current redirect url
passed in the sign in or sign up request does not match an authorized redirect URI". A free Apple ID
cannot use `com.t3tools.t3code`, so the fork's phone app is rejected.

To link the Mac's data directory to T3 Connect from the terminal (device-code sign-in, no redirect
needed):

```bash
set -a; . ./.env; set +a
vp env exec --node 26.13.1 -- node apps/server/dist/bin.mjs connect link --base-dir ~/.t3-me
vp env exec --node 26.13.1 -- node apps/server/dist/bin.mjs connect status --base-dir ~/.t3-me
```

Undo it with `connect unlink` and `connect logout` on the same `--base-dir`.

## Tailscale with Cloudflare WARP

A managed Cloudflare WARP client (Zero Trust) can stop Tailscale from signing in:

```
fetch control key: Get "https://controlplane.tailscale.com/key?v=148":
dial tcp [2606:b740:49::111]:443: connect: no route to host
```

Sign in with WARP briefly disconnected, then reconnect it:

```bash
warp-cli disconnect
/Applications/Tailscale.app/Contents/MacOS/Tailscale login   # open the printed URL
warp-cli connect
```

Once signed in, both run together, as long as WARP's split tunnel excludes `100.64.0.0/10`
(`warp-cli settings`). Repeat only if Tailscale asks to sign in again.

## Troubleshooting

| Symptom                                                                                                                   | Fix                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cannot create a iOS App Development provisioning profile … do not support the Associated Domains and Push Notifications` | Build with `T3CODE_IOS_PERSONAL_TEAM=1` after a fresh `expo prebuild --clean`. The generated `T3Code.entitlements` should list only `keychain-access-groups`. |
| `0 valid identities found` after creating the certificate                                                                 | Install the WWDR G3 intermediate (see setup).                                                                                                                 |
| iPhone: "has not been explicitly trusted by the user"                                                                     | Trust the certificate on the phone (Settings → General → VPN & Device Management).                                                                            |
| `T3 Connect commands are unavailable`                                                                                     | `.env` is missing, or the build predates it.                                                                                                                  |
