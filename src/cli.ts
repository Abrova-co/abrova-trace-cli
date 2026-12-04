#!/usr/bin/env node
import { Command } from 'commander';
import { sourcemapsUpload } from './commands/sourcemaps-upload';
import { dartSymbolsUpload } from './commands/dart-symbols-upload';
import { androidMappingUpload } from './commands/android-mapping-upload';
import pc from 'picocolors';

const pkg = require('../package.json');

const program = new Command();

program
  .name('abrova-trace')
  .description('Command-line tool for Abrova Trace')
  .version(pkg.version, '-v, --version', 'output the version number');

const sourcemaps = program
  .command('sourcemaps')
  .description('Manage sourcemaps for release stack trace resolution');

sourcemaps
  .command('upload <directory>')
  .description('Upload every .map file in <directory> to an Abrova Trace release')
  .option('--project <id>', 'Project ID (copy from the Trace project page). Falls back to ABROVA_TRACE_PROJECT env var')
  .option('--dsn <id>', 'Alias for --project (kept for backward compatibility)')
  .requiredOption('--release <version>', 'Release version this bundle belongs to (e.g. "1.2.3")')
  .option('--token <token>', 'Personal access token (ab_pat_xxx). Falls back to ABROVA_TRACE_TOKEN env var')
  .option('--api-url <url>', 'Override Trace API URL (default: https://trace.abrova.ir, or ABROVA_TRACE_API_URL env var)')
  .option('--dry-run', 'List files that would be uploaded without sending them', false)
  .action(async (directory: string, options: any) => {
    try {
      await sourcemapsUpload({
        directory,
        project: options.project || options.dsn,
        release: options.release,
        token: options.token,
        apiUrl: options.apiUrl,
        dryRun: options.dryRun,
      });
    } catch (err: any) {
      console.error(pc.red(`\nerror: ${err.message}`));
      process.exit(1);
    }
  });

const dartSymbols = program
  .command('dart-symbols')
  .description('Manage Dart symbols of obfuscated Flutter builds (--obfuscate --split-debug-info)');

dartSymbols
  .command('upload <directory>')
  .description('Upload every .symbols file in <directory> (the --split-debug-info folder) so crashes show names and lines')
  .option('--project <id>', 'Project ID (copy from the Trace project page). Falls back to ABROVA_TRACE_PROJECT env var')
  .option('--release <version>', 'Release version of this build (optional; the build id inside each file is what matches)')
  .option('--obfuscation-map <file>', 'The build\'s obfuscation map (--save-obfuscation-map); default: obfuscation.map.json in <directory>')
  .option('--token <token>', 'Personal access token (ab_pat_xxx). Falls back to ABROVA_TRACE_TOKEN env var')
  .option('--api-url <url>', 'Override Trace API URL (default: https://trace.abrova.ir, or ABROVA_TRACE_API_URL env var)')
  .option('--dry-run', 'List files that would be uploaded without sending them', false)
  .action(async (directory: string, options: any) => {
    try {
      await dartSymbolsUpload({
        directory,
        obfuscationMap: options.obfuscationMap,
        project: options.project,
        release: options.release,
        token: options.token,
        apiUrl: options.apiUrl,
        dryRun: options.dryRun,
      });
    } catch (err: any) {
      console.error(pc.red(`\nerror: ${err.message}`));
      process.exit(1);
    }
  });

const androidMapping = program
  .command('android-mapping')
  .description('Manage the R8 / ProGuard mapping files of minified Android release builds');

androidMapping
  .command('upload <path>')
  .description('Upload a mapping.txt (or the first mapping.txt in a folder) so Java/Kotlin crashes show real names and lines')
  .option('--project <id>', 'Project ID (copy from the Trace project page). Falls back to ABROVA_TRACE_PROJECT env var')
  .option('--release <version>', 'The release your app passes to the Trace SDK (e.g. "myapp@1.2.0+15"); needed for builds before Android Gradle Plugin 9')
  .option('--token <token>', 'Personal access token (ab_pat_xxx). Falls back to ABROVA_TRACE_TOKEN env var')
  .option('--api-url <url>', 'Override Trace API URL (default: https://trace.abrova.ir, or ABROVA_TRACE_API_URL env var)')
  .option('--dry-run', 'Show what would be uploaded without sending it', false)
  .action(async (path: string, options: any) => {
    try {
      await androidMappingUpload({
        path,
        project: options.project,
        release: options.release,
        token: options.token,
        apiUrl: options.apiUrl,
        dryRun: options.dryRun,
      });
    } catch (err: any) {
      console.error(pc.red(`\nerror: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();
