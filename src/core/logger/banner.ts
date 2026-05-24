import chalk from 'chalk';
import boxen from 'boxen';

const pkg = require('../../../package.json');

export function displayBanner(): void {
  const art = [
    chalk.bold.hex('#00D4FF')('███╗   ███╗ ██████╗ ██████╗ ██╗██╗     ███████╗'),
    chalk.bold.hex('#00C4EF')('████╗ ████║██╔═══██╗██╔══██╗██║██║     ██╔════╝'),
    chalk.bold.hex('#00B4DF')('██╔████╔██║██║   ██║██████╔╝██║██║     █████╗  '),
    chalk.bold.hex('#00A4CF')('██║╚██╔╝██║██║   ██║██╔══██╗██║██║     ██╔══╝  '),
    chalk.bold.hex('#0094BF')('██║ ╚═╝ ██║╚██████╔╝██████╔╝██║███████╗███████╗'),
    chalk.bold.hex('#0084AF')('╚═╝     ╚═╝ ╚═════╝ ╚═════╝ ╚═╝╚══════╝╚══════╝'),
  ].join('\n');

  const subtitle = chalk.dim('RELEASE') + chalk.bold.hex('#FF6B35')('X');

  console.log('\n' + art);
  console.log(`\n  ${subtitle}  ${chalk.dim('v' + pkg.version)}  ${chalk.dim('—')}  ${chalk.italic.dim('Ship Mobile Apps Faster. Automate Everything.')}`);
  console.log('');

  const quickRef = [
    chalk.dim('  ') + chalk.cyan('mobile-release init') + chalk.dim('                  Setup project'),
    chalk.dim('  ') + chalk.cyan('mobile-release bump patch|minor|major') + chalk.dim('  Bump version'),
    chalk.dim('  ') + chalk.cyan('mobile-release build apk --flavor prod') + chalk.dim(' Build APK'),
    chalk.dim('  ') + chalk.cyan('mobile-release release production') + chalk.dim('      Full release'),
  ].join('\n');

  console.log(quickRef);
  console.log('');
}

export function displayReleaseSummary(data: {
  version: string;
  environment: string;
  buildType: string;
  artifacts: string[];
  deployments: string[];
  duration: number;
  gitTag?: string;
}): void {
  const lines = [
    chalk.bold.green('🚀 Release Complete!'),
    '',
    `  ${chalk.dim('Version')}        ${chalk.bold.cyan(data.version)}`,
    `  ${chalk.dim('Environment')}    ${chalk.bold(data.environment)}`,
    `  ${chalk.dim('Build Type')}     ${chalk.bold(data.buildType)}`,
    '',
    chalk.bold('  Artifacts:'),
    ...data.artifacts.map(a => `    ${chalk.green('✓')} ${chalk.white(a)}`),
    '',
    chalk.bold('  Deployments:'),
    ...data.deployments.map(d => `    ${chalk.green('✓')} ${chalk.white(d)}`),
    '',
    data.gitTag ? `  ${chalk.dim('Git Tag')}        ${chalk.yellow(data.gitTag)}` : '',
    `  ${chalk.dim('Duration')}       ${chalk.white(formatDuration(data.duration))}`,
  ].filter(l => l !== undefined);

  console.log(
    boxen(lines.join('\n'), {
      padding: { top: 1, bottom: 1, left: 2, right: 2 },
      margin: { top: 1, bottom: 1 },
      borderStyle: 'round',
      borderColor: 'green',
    })
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}
