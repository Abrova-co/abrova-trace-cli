import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import FormData from 'form-data';
import pc from 'picocolors';
import { humanBytes, postFormData, resolveApiUrl, resolveProject, resolveToken, safeParse } from './sourcemaps-upload';

interface AndroidMappingUploadOptions {
  path: string;
  project?: string;
  release?: string;
  token?: string;
  apiUrl?: string;
  dryRun: boolean;
}

/** The API takes up to 150 MB per file; mapping files are sent gzipped (about a tenth of their size). */
const MAX_UPLOAD_BYTES = 150 * 1024 * 1024;

/**
 * Uploads the R8 / ProGuard mapping file of a minified Android release build (`mapping.txt`, by default in
 * `build/app/outputs/mapping/release/` or `app/build/outputs/mapping/release/`). Abrova Trace then shows that build's
 * Java/Kotlin crashes with real class, method and file names and lines. Sent gzipped, in one request.
 *
 * `--release` must be the release the app gives the Trace SDK (e.g. "myapp@1.2.0+15"): builds made with Android
 * Gradle Plugin 8 or older are matched by it. AGP 9 builds write the mapping's id into every stack frame and are
 * matched by that as well.
 */
export async function androidMappingUpload(opts: AndroidMappingUploadOptions): Promise<void> {
  const token = resolveToken(opts.token);
  const projectId = resolveProject(opts.project);
  const apiUrl = resolveApiUrl(opts.apiUrl);
  const file = findMappingFile(resolve(opts.path));
  const size = statSync(file).size;

  console.log(pc.bold(`\nAbrova Trace — Android mapping upload`));
  console.log(`  file:      ${pc.dim(file)} (${humanBytes(size)})`);
  if (opts.release) console.log(`  release:   ${pc.cyan(opts.release)}`);
  console.log(`  project:   ${pc.dim(projectId)}`);
  console.log(`  api:       ${pc.dim(apiUrl)}`);
  if (!opts.release) {
    console.log(
      pc.yellow(
        `  ! no --release: only builds that write the mapping id in their frames (Android Gradle Plugin 9+) will be matched.\n` +
          `    Give the release your app passes to the Trace SDK so older builds are matched too.`,
      ),
    );
  }

  if (opts.dryRun) {
    console.log(pc.yellow(`\n[dry-run] Would upload ${basename(file)}. Skipping request.`));
    return;
  }

  const started = Date.now();
  const gz = gzipSync(readFileSync(file), { level: 9 });
  if (gz.length > MAX_UPLOAD_BYTES) {
    throw new Error(`${basename(file)} is ${humanBytes(gz.length)} gzipped, over the ${humanBytes(MAX_UPLOAD_BYTES)} limit`);
  }
  const form = new FormData();
  if (opts.release) form.append('release_version', opts.release);
  form.append('mapping', gz, { filename: `${basename(file)}.gz`, contentType: 'application/gzip' });
  const url = `${apiUrl}/api/projects/${encodeURIComponent(projectId)}/android-mappings`;
  const response = await postFormData(url, form, token);
  const body = safeParse(response.body) || {};
  if (response.status < 200 || response.status >= 300) {
    const message = body.error || body.message || response.body || 'Unknown error';
    throw new Error(`${basename(file)}: HTTP ${response.status}: ${message}`);
  }
  const m = body.mapping || {};
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`  ${pc.green('✓')} ${basename(file)} ${pc.dim(`id ${String(m.map_id ?? '?').slice(0, 12)}…, ${humanBytes(gz.length)} sent`)}`);
  console.log(pc.green(`\n✓ Uploaded the mapping file in ${elapsed}s`) + (m.matched_by ? pc.dim(` (matched by ${m.matched_by})`) : ''));
}

/** The mapping file: the path itself, or a mapping.txt inside the given folder (its subfolders too). */
export function findMappingFile(path: string): string {
  if (!existsSync(path)) throw new Error(`${path} does not exist`);
  if (statSync(path).isFile()) return path;
  const found = findIn(path);
  if (!found) {
    throw new Error(`No mapping.txt in ${path}. Build a minified release first (build/app/outputs/mapping/release/mapping.txt).`);
  }
  return found;
}

function findIn(dir: string): string | null {
  let entries: string[];
  try {
    entries = readdirSync(dir).sort();
  } catch (err: any) {
    throw new Error(`Cannot read directory ${dir}: ${err.message}`);
  }
  if (entries.includes('mapping.txt') && statSync(join(dir, 'mapping.txt')).isFile()) return join(dir, 'mapping.txt');
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      const inner = findIn(full);
      if (inner) return inner;
    }
  }
  return null;
}
