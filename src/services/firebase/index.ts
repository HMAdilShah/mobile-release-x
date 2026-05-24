import * as fs from 'fs-extra';
import * as path from 'path';
import { Executor } from '../../core/executor';
import { Logger } from '../../core/logger';

export interface FirebaseDeployOptions {
  appId: string;
  artifactPath: string;
  groups?: string;
  releaseNotes?: string;
  releaseNotesFile?: string;
  token?: string;
}

export interface FirebaseDeployResult {
  success: boolean;
  downloadUrl?: string;
  releaseId?: string;
  error?: string;
}

export class FirebaseService {

  static async deploy(opts: FirebaseDeployOptions): Promise<FirebaseDeployResult> {
    await Executor.requireTool('firebase', 'npm install -g firebase-tools');

    const args = [
      'appdistribution:distribute',
      opts.artifactPath,
      '--app', opts.appId,
    ];

    if (opts.groups) {
      args.push('--groups', opts.groups);
    }

    if (opts.releaseNotes) {
      // Write to temp file to handle multi-line notes
      const tmpFile = path.join(process.cwd(), '.mrx-release-notes.tmp');
      await fs.writeFile(tmpFile, opts.releaseNotes, 'utf-8');
      args.push('--release-notes-file', tmpFile);
    } else if (opts.releaseNotesFile) {
      if (await fs.pathExists(opts.releaseNotesFile)) {
        args.push('--release-notes-file', opts.releaseNotesFile);
      }
    }

    const env: Record<string, string> = {};
    if (opts.token || process.env.FIREBASE_TOKEN) {
      env.FIREBASE_TOKEN = opts.token || process.env.FIREBASE_TOKEN!;
    }

    try {
      const result = await Executor.run('firebase', args, { env, silent: true });

      // Clean up temp file
      const tmpFile = path.join(process.cwd(), '.mrx-release-notes.tmp');
      if (await fs.pathExists(tmpFile)) {
        await fs.remove(tmpFile);
      }

      // Parse output for download URL
      const downloadMatch = result.stdout.match(/https:\/\/appdistribution\.firebase\.dev[^\s]*/);

      return {
        success: true,
        downloadUrl: downloadMatch?.[0],
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message,
      };
    }
  }

  static async listApps(projectId: string): Promise<{ appId: string; displayName: string; platform: string }[]> {
    try {
      const result = await Executor.run('firebase', [
        'apps:list',
        '--project', projectId,
        '--json',
      ], { silent: true });

      const data = JSON.parse(result.stdout);
      return (data.result || []).map((app: any) => ({
        appId: app.appId,
        displayName: app.displayName,
        platform: app.platform,
      }));
    } catch {
      return [];
    }
  }

  static async createTesterGroup(projectId: string, groupName: string, emails: string[]): Promise<void> {
    await Executor.run('firebase', [
      'appdistribution:group:create',
      groupName,
      '--project', projectId,
    ], { silent: true });

    if (emails.length > 0) {
      await Executor.run('firebase', [
        'appdistribution:testers:add',
        ...emails,
        '--group', groupName,
        '--project', projectId,
      ], { silent: true });
    }

    Logger.success(`Tester group "${groupName}" created with ${emails.length} members`);
  }

  static async validateToken(): Promise<boolean> {
    try {
      await Executor.run('firebase', ['--version'], { silent: true });
      return true;
    } catch {
      return false;
    }
  }

  static async getLoginToken(): Promise<string> {
    Logger.info('Opening browser for Firebase authentication...');
    const result = await Executor.run('firebase', ['login:ci'], { silent: false });
    const tokenMatch = result.stdout.match(/1\/[a-zA-Z0-9_-]+/);
    if (!tokenMatch) {
      throw new Error('Could not extract Firebase token from login output');
    }
    return tokenMatch[0];
  }
}
