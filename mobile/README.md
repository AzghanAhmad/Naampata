# NAAMPATA mobile (Flutter, user app)

Consumer-only Flutter app for NAAMPATA (Android + iOS). It talks directly to the
NestJS API (`<host>/api/v1`). Admin features are not part of this app.

Source of truth: `docs/api-contract.md`, `docs/web-features.md`.
Architecture and the feature-agent guide: `docs/architecture.md`.

## Versions

| Tool | Version |
|---|---|
| Flutter | 3.50.3 (stable) |
| Dart | 3.14 (`sdk: ^3.14.3`) |
| State | flutter_riverpod 3 (no codegen) |
| Routing | go_router 18 |
| HTTP | dio 5 |

This Flutter release deprecates `package:flutter/material.dart`; the code
imports `package:material_ui/material_ui.dart` instead.

## Setup

```powershell
# Windows
$env:Path = "E:\tools\flutter\bin;" + $env:Path
cd mobile
flutter pub get
```

On Windows, `flutter pub get` needs symlink support: enable **Developer Mode**
(Settings > Privacy & security > For developers) and, if git paths get too
long, `git config --global core.longpaths true`.

Not installed on this machine: Android SDK / Xcode, so `flutter run`/`build`
were not exercised here. `flutter analyze` and `flutter test` work without them.

## Configuration (`--dart-define`)

| Define | Meaning | Default |
|---|---|---|
| `APP_ENV` | `dev` / `staging` / `prod` | `dev` |
| `API_BASE_URL` | API **host only**, without `/api/v1` (the client appends it) | dev only: `http://10.0.2.2:3000` (Android emulator) or `http://localhost:3000` (iOS simulator) |
| `SITE_URL` | public website | `https://naampata.com` |
| `APP_VERSION` | used in the User-Agent `NAAMPATAMobile/<version> (<platform>)` | `1.0.0` |

All defaults live only in `lib/core/config/app_config.dart`. Use a file:

```bash
cp config/dev.example.json config/dev.json    # real files are git-ignored
flutter run --dart-define-from-file=config/dev.json
```

Examples: `config/dev.example.json`, `staging.example.json`, `prod.example.json`.
For a real device, set `API_BASE_URL` to your machine's LAN address
(`http://192.168.x.x:3000`) or a deployed HTTPS host. Never put secrets or API
keys in these files.

### Running

* **Android emulator**: start the backend on port 3000, then
  `flutter run --dart-define-from-file=config/dev.json` (host `10.0.2.2` reaches
  your computer; cleartext HTTP is allowed in debug builds only).
* **iOS simulator**: use `API_BASE_URL=http://localhost:3000` (ATS local
  networking is enabled in `Info.plist`).

### Google Maps

The business page shows the address and an **Open in Google Maps** link always;
the embedded map (`google_maps_flutter`) mounts only after the user taps
**Show map**. The key is **never** read by Dart code or committed; it is injected
into the native manifests. Without a key the app works the same, and the map
shows "The map could not load. Here is the address." after 15 seconds.

* **Android**: add `GOOGLE_MAPS_API_KEY=<key>` to `android/local.properties`
  (gitignored) or export the `GOOGLE_MAPS_API_KEY` environment variable. It feeds
  the manifest placeholder `${GOOGLE_MAPS_API_KEY}` (`app/build.gradle.kts`).
* **iOS**: create `ios/Flutter/Secrets.xcconfig` (gitignored) containing
  `GOOGLE_MAPS_API_KEY = <key>`. `Debug/Release.xcconfig` include it optionally,
  `Info.plist` reads `GMSApiKey = $(GOOGLE_MAPS_API_KEY)` and `AppDelegate` passes
  it to the Maps SDK.
* Restrict the key in the Google Cloud console to the app's package name /
  bundle id and to the Maps SDK for Android / iOS only.
* Location: the permission is asked only after the user taps "Use my location";
  the point is sent to `GET /places/nearest` and never stored (only the city is).

### Fonts

Inter is loaded with `google_fonts` (downloaded on first run, then cached; the
system font is used until then or offline). Bundling the font files in `assets/`
is a possible later change.

## Quality gates

```bash
flutter analyze
flutter test
```

## Security notes

* Only the **refresh token** is persisted (flutter_secure_storage: iOS Keychain
  `first_unlock`, Android Keystore-backed cipher storage). The access token and
  its expiry live in memory only.
* Android: `allowBackup=false` so the encrypted store is never restored on
  another device.
* Debug request logging redacts `Authorization`, tokens, passwords and codes.
* Error messages shown to users never contain stack traces.

## Known limitations

* Google / Apple sign-in are hidden (backend audience limitation, contract
  section 6). A TODO marks the spot in `login_screen.dart`.
* No push notifications (no device-token endpoint); polling only, later phases.
* App launcher icon is not generated (`flutter_launcher_icons` needs an extra
  dependency/network). Source images: `assets/images/icon-mark.png`.
* Feature screens other than auth are placeholders until their phases land.
* Builds (APK/IPA) were not produced here (no Android SDK / Xcode).
