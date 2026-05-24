import { Command } from 'commander';
import { displayBanner } from './core/logger/banner';
import { registerVersionCommands } from './commands/version';
import { registerBuildCommands } from './commands/build';
import { registerDeployCommands } from './commands/deploy';
import { registerChangelogCommands } from './commands/changelog';
import { registerReleaseCommands } from './commands/release';
import { registerCiCommands } from './commands/ci';
import { registerArtifactCommands } from './commands/artifacts';
import { registerStatusCommand } from './commands/status';
import { initCommand } from './commands/init';
import { checkForUpdates } from './utils/updater';
import { Logger } from './core/logger';
import { Executor } from './core/executor';
import { pluginRegistry } from './plugins';
import { loadConfig } from './core/config';

const pkg = require('../package.json');

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const isHelp = args.length === 0 || args[0] === '--help' || args[0] === '-h';
  if (isHelp) displayBanner();

  checkForUpdates(pkg.version);

  const program = new Command();

  program
    .name('mobile-release')
    .description('🚀 MobileReleaseX — Ship Mobile Apps Faster. Automate Everything.')
    .version(pkg.version, '-v, --version', 'Display current version')
    .option('--verbose', 'Enable verbose logging')
    .option('--no-color', 'Disable colored output')
    .option('--dry-run', 'Simulate actions without executing them')
    .option('--config <path>', 'Path to config file', '.mrx.yml');

  program.hook('preAction', (thisCommand) => {
    const opts = thisCommand.opts();
    if (opts.verbose) Logger.setVerbose(true);
    if (opts.dryRun) Executor.setDryRun(true);
  });

  initCommand(program);
  registerVersionCommands(program);
  registerBuildCommands(program);
  registerDeployCommands(program);
  registerChangelogCommands(program);
  registerReleaseCommands(program);
  registerCiCommands(program);
  registerArtifactCommands(program);
  registerStatusCommand(program);

  try {
    const config = await loadConfig().catch(() => null);
    if (config?.plugins?.length) {
      await pluginRegistry.load(config.plugins);
    }
  } catch { /* never block CLI startup */ }

  program.on('command:*', () => {
    Logger.error(`Unknown command: ${program.args.join(' ')}`);
    Logger.info('Run `mobile-release --help` to see available commands');
    process.exit(1);
  });

  program.exitOverride();

  try {
    await program.parseAsync(process.argv);
  } catch (err: any) {
    if (err.code === 'commander.helpDisplayed' || err.code === 'commander.version') return;
    Logger.error(err.message || 'Unexpected error');
    if (process.env.MRX_DEBUG) console.error(err.stack);
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason: any) => {
  Logger.error('Unhandled error: ' + (reason?.message || String(reason)));
  process.exit(1);
});

process.on('SIGINT', () => {
  Logger.blank();
  Logger.warning('Release interrupted by user');
  process.exit(130);
});

main();
