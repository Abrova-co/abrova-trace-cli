import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import FormData from 'form-data';
import pc from 'picocolors';
import { humanBytes, postFormData, resolveApiUrl, resolveProject, resolveToken, safeParse } from './sourcemaps-upload';

interface DartSymbolsUploadOptions {
  directory: string;
  project?: string;
  release?: string;
  token?: string;
  apiUrl?: string;
  dryRun: boolean;
  /** The build's obfuscation map (--save-obfuscation-map); default: an obfuscation.map.json in <directory>. */
  obfuscationMap?: string;
}

/** One file per request; the API takes up to 50 MB (the files are sent gzipped, about a third of their size). */
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/**
 * Uploads the Dart symbols of an obfuscated Flutter build: every `*.symbols` file in <directory> (the folder given to
 * `flutter build ... --obfuscate --split-debug-info=<directory>`). Abrova Trace then shows that build's crashes with
 * function names, files and lines. Each file is sent gzipped, in its own request.
 */
export async function dartSymbolsUpload(opts: DartSymbolsUploadOptions): Promise<void> {
  const token = resolveToken(opts.token);
  const projectId = resolveProject(opts.project);
  const apiUrl = resolveApiUrl(opts.apiUrl);
  const directory = resolve(opts.directory);
  const files = collectSymbolFiles(directory);
  const mapFile = opts.obfuscationMap ? resolve(opts.obfuscationMap) : findObfuscationMap(directory);
  if (opts.obfuscationMap && !existsSync(mapFile!)) throw new Error(`No obfuscation map at ${mapFile}`);

  if (files.length === 0) {
    throw new Error(
      `No .symbols files found in ${directory}. Build with --obfuscate --split-debug-info=${opts.directory} first.`,
    );
  }

  const totalBytes = files.reduce((sum, f) => sum + statSync(f).size, 0);
  console.log(pc.bold(`\nAbrova Trace — Dart symbols upload`));
  console.log(`  directory: ${pc.dim(directory)}`);
  console.log(`  files:     ${pc.cyan(String(files.length))} (${humanBytes(totalBytes)})`);
  if (opts.release) console.log(`  release:   ${pc.cyan(opts.release)}`);
  if (mapFile) console.log(`  map:       ${pc.dim(mapFile)}`);
  console.log(`  project:   ${pc.dim(projectId)}`);
  console.log(`  api:       ${pc.dim(apiUrl)}`);

  if (opts.dryRun) {
    console.log(pc.yellow(`\n[dry-run] Would upload ${files.length} file(s)${mapFile ? ' and the obfuscation map' : ''}. Skipping request.`));
    for (const f of files) console.log(`  ${pc.dim('•')} ${basename(f)}`);
    if (mapFile) console.log(`  ${pc.dim('•')} ${basename(mapFile)}`);
    return;
  }

  const url = `${apiUrl}/api/projects/${encodeURIComponent(projectId)}/dart-symbols`;
  const started = Date.now();
  const buildIds: string[] = [];
  for (const [index, file] of files.entries()) {
    const gz = gzipSync(readFileSync(file), { level: 9 });
    if (gz.length > MAX_UPLOAD_BYTES) {
      throw new Error(`${basename(file)} is ${humanBytes(gz.length)} gzipped, over the ${humanBytes(MAX_UPLOAD_BYTES)} limit`);
    }
    const form = new FormData();
    if (opts.release) form.append('release_version', opts.release);
    form.append('symbols', gz, { filename: `${basename(file)}.gz`, contentType: 'application/gzip' });
    const response = await postFormData(url, form, token);
    const body = safeParse(response.body) || {};
    if (response.status < 200 || response.status >= 300) {
      const message = body.error || body.message || response.body || 'Unknown error';
      const done = index > 0 ? ` (${index} of ${files.length} files uploaded; run again after fixing this)` : '';
      throw new Error(`${basename(file)}: HTTP ${response.status}: ${message}${done}`);
    }
    const s = body.symbols || {};
    if (s.build_id) buildIds.push(String(s.build_id));
    console.log(`  ${pc.green('✓')} ${basename(file)} ${pc.dim(`build ${s.build_id ?? '?'} (${s.arch ?? '?'}), ${humanBytes(gz.length)} sent`)}`);
  }
  if (mapFile && buildIds.length > 0) {
    // The map names the build's types; it is the same for every CPU type of one build, so it is sent once with all of
    // their build ids. Trace then shows real type names in issue titles and breadcrumbs.
    const gz = gzipSync(readFileSync(mapFile), { level: 9 });
    const form = new FormData();
    form.append('build_ids', buildIds.join(','));
    if (opts.release) form.append('release_version', opts.release);
    form.append('map', gz, { filename: `${basename(mapFile)}.gz`, contentType: 'application/gzip' });
    const response = await postFormData(`${apiUrl}/api/projects/${encodeURIComponent(projectId)}/dart-obfuscation-maps`, form, token);
    const body = safeParse(response.body) || {};
    if (response.status < 200 || response.status >= 300) {
      const message = body.error || body.message || response.body || 'Unknown error';
      throw new Error(`${basename(mapFile)}: HTTP ${response.status}: ${message} (the Dart symbols are uploaded; run again to send the map)`);
    }
    console.log(`  ${pc.green('✓')} ${basename(mapFile)} ${pc.dim(`${body.map?.type_names ?? '?'} type names, ${humanBytes(gz.length)} sent`)}`);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(pc.green(`\n✓ Uploaded ${files.length} Dart symbols file${files.length === 1 ? '' : 's'}${mapFile && buildIds.length ? ' and the obfuscation map' : ''} in ${elapsed}s`));
}

/** An obfuscation.map.json in `dir` or its subfolders, or null. */
export function findObfuscationMap(dir: string): string | null {
  let entries: string[];
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return null;
  }
  if (entries.includes('obfuscation.map.json')) return join(dir, 'obfuscation.map.json');
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      const inner = findObfuscationMap(full);
      if (inner) return inner;
    }
  }
  return null;
}

/** Every *.symbols file in `dir` and its subfolders, sorted. */
export function collectSymbolFiles(dir: string): string[] {
  const out: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch (err: any) {
    throw new Error(`Cannot read directory ${dir}: ${err.message}`);
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...collectSymbolFiles(full));
    else if (entry.endsWith('.symbols')) out.push(full);
  }
  return out.sort();
}
