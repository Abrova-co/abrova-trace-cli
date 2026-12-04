# Changelog

## 0.4.0 - 2026-12-04

- `dart-symbols upload` also sends the build's obfuscation map (`obfuscation.map.json` in the folder, or `--obfuscation-map <file>`), written with `--extra-gen-snapshot-options=--save-obfuscation-map=<file>`. Abrova Trace then shows real type names in issue titles and breadcrumbs too.
- `--project` also takes the Project ID from Project settings.

## 0.3.0 - 2026-12-04

- `abrova-trace android-mapping upload <path>` uploads the mapping file of a minified Android release build (R8 or ProGuard `mapping.txt`), so its Java and Kotlin crashes show real class, method and file names and lines. `--release` takes the release your app passes to the Trace SDK.

## 0.2.0 - 2026-12-03

- `abrova-trace dart-symbols upload <directory>` uploads the Dart symbols of an obfuscated Flutter build (the `--split-debug-info` folder), so its crashes show function names, files and lines.

## 0.1.3 - 2026-11-16

- The "no token" messages link the token page directly: https://console.abrova.ir/dashboard/account/tokens.

## 0.1.2 - 2026-11-01

- A folder too big for one upload is sent in parts automatically.
- A file over 50 MB is reported before anything is uploaded.
- `--api-url` works with an address that has a port.

## 0.1.1 - 2026-10-05

First public release.

- `abrova-trace sourcemaps upload <directory>` uploads every `.map` file in a directory, including subdirectories, to a release.
- Authentication with a personal access token, passed with `--token` or `ABROVA_TRACE_TOKEN`.
- Project selection with `--project` or `ABROVA_TRACE_PROJECT`.
- `--dry-run` lists the files that would be uploaded without sending them.
- `--api-url` or `ABROVA_TRACE_API_URL` sets the Trace API base URL.
- Exit code `1` on any error, for use in CI pipelines.
