import chalk from 'chalk';
import { Logger } from '../core/logger';

export async function checkForUpdates(currentVersion: string): Promise<void> {
  // Lightweight version check - non-blocking
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(
      `https://registry.npmjs.org/mobile-release-x/latest`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (!res.ok) return;

    const data = await res.json() as { version: string };
    const latest = data.version;

    if (latest && latest !== currentVersion && isNewer(latest, currentVersion)) {
      console.log('');
      console.log(
        chalk.bgYellow.black(' UPDATE ') +
        chalk.dim(` v${currentVersion} → `) +
        chalk.green(`v${latest}`) +
        chalk.dim('  Run: ') +
        chalk.cyan('npm install -g mobile-release-x')
      );
      console.log('');
    }
  } catch {
    // Silently ignore network errors
  }
}

function isNewer(latest: string, current: string): boolean {
  const toNum = (v: string) => v.split('.').map(Number);
  const [lM, lm, lp] = toNum(latest);
  const [cM, cm, cp] = toNum(current);
  
  if (lM !== cM) return lM > cM;
  if (lm !== cm) return lm > cm;
  return lp > cp;
}
