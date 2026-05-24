import { execa, ExecaError } from 'execa';
import { Logger } from '../logger';

export interface ExecOptions {
  cwd?: string;
  env?: Record<string, string>;
  dryRun?: boolean;
  silent?: boolean;
  timeout?: number;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export class Executor {
  static dryRun = false;

  static setDryRun(val: boolean): void {
    this.dryRun = val;
  }

  static async run(
    command: string,
    args: string[] = [],
    options: ExecOptions = {}
  ): Promise<ExecResult> {
    const { cwd = process.cwd(), env, dryRun = this.dryRun, silent = false, timeout = 300000 } = options;

    const cmdStr = `${command} ${args.join(' ')}`.trim();
    Logger.debug(`Executing: ${cmdStr}`);

    if (dryRun) {
      Logger.dim(`  [dry-run] ${cmdStr}`);
      return { stdout: '', stderr: '', exitCode: 0 };
    }

    try {
      const result = await execa(command, args, {
        cwd,
        env: { ...process.env, ...env },
        timeout,
        reject: false,
      });

      if (!silent && result.stdout) {
        Logger.debug(result.stdout);
      }

      if (result.exitCode !== 0) {
        throw new Error(result.stderr || `Command failed with exit code ${result.exitCode}`);
      }

      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode ?? 0,
      };
    } catch (err: any) {
      const message = err.stderr || err.message || `Command failed: ${cmdStr}`;
      throw new Error(message);
    }
  }

  static async runShell(script: string, options: ExecOptions = {}): Promise<ExecResult> {
    return this.run('sh', ['-c', script], options);
  }

  static async which(command: string): Promise<boolean> {
    try {
      await execa('which', [command], { reject: false });
      return true;
    } catch {
      return false;
    }
  }

  static async requireTool(tool: string, installHint?: string): Promise<void> {
    const found = await this.which(tool);
    if (!found) {
      const hint = installHint ? `\n  Install with: ${installHint}` : '';
      throw new Error(`Required tool not found: ${tool}${hint}`);
    }
  }
}
