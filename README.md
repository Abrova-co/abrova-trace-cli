# Abrova Trace CLI

Uploads JavaScript source maps to Abrova Trace so that minified stack traces are shown with their original file names and line numbers.

## Requirements

- Node.js 18 or later

## Install

```
# .npmrc (in your project root)
@abrova-trace:registry=https://center.abrova.ir/api/packages/abrova/npm/
```

```
npm install --save-dev @abrova-trace/cli
```

Run it from your project with `npx`:

```
npx abrova-trace --help
```

## Quick start

You need a personal access token (it starts with `ab_pat_`) and your project ID. Both come from the Abrova console. A project API key does not work here.

```
export ABROVA_TRACE_TOKEN=ab_pat_your_token
export ABROVA_TRACE_PROJECT=your_project_id

npx abrova-trace sourcemaps upload ./dist --release 1.2.3
```

Every `.map` file in the directory and its subdirectories is uploaded and attached to the release. Use the same release value that you pass to the SDK as `release`.

## Usage

```
abrova-trace sourcemaps upload <directory> --release <version> [options]
```

| Flag | Environment variable | Description |
|---|---|---|
| `--release <version>` | none | Release the source maps belong to. Required. |
| `--project <id>` | `ABROVA_TRACE_PROJECT` | Project ID. Required, as a flag or a variable. |
| `--token <token>` | `ABROVA_TRACE_TOKEN` | Personal access token. Required, as a flag or a variable. |
| `--api-url <url>` | `ABROVA_TRACE_API_URL` | Base URL of the Trace API. Default: `https://trace.abrova.ir`. |
| `--dry-run` | none | List the files that would be uploaded without sending them. |

A flag takes precedence over its environment variable. The command exits with code `0` on success and `1` on any error, so a failed upload can stop a deployment.

### CI example

Upload the source maps of a Next.js build (with `productionBrowserSourceMaps: true` in `next.config.js`). Store `ABROVA_TRACE_TOKEN` and `ABROVA_TRACE_PROJECT` as secrets in your CI system.

```
npm ci
npm run build
npx abrova-trace sourcemaps upload .next/static/chunks --release "$NEXT_PUBLIC_APP_VERSION"
```

### Dart symbols (obfuscated Flutter builds)

```
abrova-trace dart-symbols upload <directory> [options]
```

A Flutter build made with `--obfuscate --split-debug-info=<directory>` reports crashes without names. Upload the `.symbols` files of that directory and Abrova Trace shows the crashes with function names, files and lines. Files are matched by the build id inside them, so `--release` is optional, and crashes that came in before the upload are made readable too.

```
flutter build apk --release --obfuscate --split-debug-info=build/symbols
npx abrova-trace dart-symbols upload build/symbols
```

Add `--extra-gen-snapshot-options=--save-obfuscation-map=build/symbols/obfuscation.map.json` to the build and the map is sent too (or give it with `--obfuscation-map <file>`): Abrova Trace then shows real type names in issue titles and breadcrumbs (for example `media: ServerFailure` instead of `media: qfb`).

```
flutter build apk --release --obfuscate --split-debug-info=build/symbols \
  --extra-gen-snapshot-options=--save-obfuscation-map=build/symbols/obfuscation.map.json
npx abrova-trace dart-symbols upload build/symbols
```

It takes the same `--project`, `--token`, `--api-url` and `--dry-run` options. Each file is sent gzipped, one per request (up to 50 MB gzipped).

### Android mapping files (minified Android release builds)

```
abrova-trace android-mapping upload <path> [options]
```

A release build with minify on (R8 or ProGuard; Flutter turns it on for Android release builds) renames classes and methods, so its Java and Kotlin crashes are hard to read. Upload the build's `mapping.txt` and Abrova Trace shows those crashes with the real class, method and file names and lines. `<path>` is the file, or a folder with a `mapping.txt` in it. Crashes that came in before the upload are made readable too.

Give `--release` the same release your app passes to the Trace SDK: builds made with Android Gradle Plugin 8 or older are matched by it. Builds made with Android Gradle Plugin 9 or newer write the mapping's id into their crashes and are matched by that as well.

```
flutter build apk --release
npx abrova-trace android-mapping upload build/app/outputs/mapping/release/mapping.txt --release "myapp@1.2.0+15"
```

For a native Android app the file is in `app/build/outputs/mapping/release/`. It takes the same `--project`, `--token`, `--api-url` and `--dry-run` options. The file is sent gzipped (up to 150 MB gzipped).

## License

MIT, see LICENSE
