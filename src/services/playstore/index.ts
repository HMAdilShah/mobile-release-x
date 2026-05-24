import * as fs from 'fs-extra';
import * as path from 'path';
import { Logger } from '../../core/logger';

export type PlayStoreTrack = 'internal' | 'alpha' | 'beta' | 'production';

export interface PlayStoreDeployOptions {
  packageName: string;
  serviceAccountPath: string;
  aabPath: string;
  track: PlayStoreTrack;
  rolloutPercentage?: number;
  releaseNotes?: { language: string; text: string }[];
  versionName?: string;
}

export interface PlayStoreDeployResult {
  success: boolean;
  versionCode?: number;
  editId?: string;
  error?: string;
}

export class PlayStoreService {

  /**
   * Upload an AAB to the Play Store using the Google Play Developer API.
   * Requires googleapis npm package and a valid service account JSON.
   */
  static async deploy(opts: PlayStoreDeployOptions): Promise<PlayStoreDeployResult> {
    // Verify inputs
    if (!await fs.pathExists(opts.serviceAccountPath)) {
      return { success: false, error: `Service account not found: ${opts.serviceAccountPath}` };
    }

    if (!await fs.pathExists(opts.aabPath)) {
      return { success: false, error: `AAB file not found: ${opts.aabPath}` };
    }

    // Ensure googleapis is available
    const googleapis = await ensureGoogleapis();
    if (!googleapis) {
      return { success: false, error: 'googleapis package not available. Run: npm install googleapis' };
    }

    try {
      const { google } = googleapis;

      // Auth via service account
      const auth = new google.auth.GoogleAuth({
        keyFile: opts.serviceAccountPath,
        scopes: ['https://www.googleapis.com/auth/androidpublisher'],
      });

      const androidpublisher = google.androidpublisher({ version: 'v3', auth });
      const packageName = opts.packageName;

      Logger.debug(`Creating edit for package: ${packageName}`);

      // 1. Create edit session
      const editInsert = await androidpublisher.edits.insert({ packageName });
      const editId = editInsert.data.id!;
      Logger.debug(`Edit ID: ${editId}`);

      // 2. Upload bundle
      Logger.debug(`Uploading AAB: ${opts.aabPath}`);
      const bundleUpload = await androidpublisher.edits.bundles.upload({
        packageName,
        editId,
        media: {
          mimeType: 'application/octet-stream',
          body: fs.createReadStream(opts.aabPath),
        },
      });

      const versionCode = bundleUpload.data.versionCode!;
      Logger.debug(`Bundle uploaded, versionCode: ${versionCode}`);

      // 3. Build release object
      const releaseStatus =
        opts.track === 'production' && opts.rolloutPercentage && opts.rolloutPercentage < 100
          ? 'inProgress'
          : 'completed';

      const release: any = {
        versionCodes: [String(versionCode)],
        status: releaseStatus,
      };

      if (releaseStatus === 'inProgress') {
        release.userFraction = (opts.rolloutPercentage || 100) / 100;
      }

      if (opts.versionName) {
        release.name = opts.versionName;
      }

      if (opts.releaseNotes && opts.releaseNotes.length > 0) {
        release.releaseNotes = opts.releaseNotes.map(n => ({
          language: n.language,
          text: n.text.substring(0, 500), // Play Store 500 char limit
        }));
      }

      // 4. Assign to track
      await androidpublisher.edits.tracks.update({
        packageName,
        editId,
        track: opts.track,
        requestBody: {
          track: opts.track,
          releases: [release],
        },
      });

      Logger.debug(`Assigned to track: ${opts.track}`);

      // 5. Commit the edit
      await androidpublisher.edits.commit({ packageName, editId });
      Logger.debug(`Edit ${editId} committed`);

      return { success: true, versionCode, editId };

    } catch (err: any) {
      const message = err?.errors?.[0]?.message || err?.message || 'Unknown Play Store error';
      return { success: false, error: message };
    }
  }

  /**
   * List all active releases across tracks.
   */
  static async listReleases(
    packageName: string,
    serviceAccountPath: string
  ): Promise<{ track: string; versionCodes: string[]; status: string }[]> {
    const googleapis = await ensureGoogleapis();
    if (!googleapis) return [];

    try {
      const { google } = googleapis;
      const auth = new google.auth.GoogleAuth({
        keyFile: serviceAccountPath,
        scopes: ['https://www.googleapis.com/auth/androidpublisher'],
      });

      const androidpublisher = google.androidpublisher({ version: 'v3', auth });

      const editInsert = await androidpublisher.edits.insert({ packageName });
      const editId = editInsert.data.id!;

      const tracks = await androidpublisher.edits.tracks.list({ packageName, editId });

      // Abort edit (don't commit - just reading)
      await androidpublisher.edits.delete({ packageName, editId });

      return (tracks.data.tracks || []).map((t: any) => ({
        track: t.track,
        versionCodes: (t.releases?.[0]?.versionCodes || []),
        status: t.releases?.[0]?.status || 'unknown',
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get the latest version code from the Play Store.
   */
  static async getLatestVersionCode(
    packageName: string,
    serviceAccountPath: string
  ): Promise<number | null> {
    const releases = await this.listReleases(packageName, serviceAccountPath);
    const codes = releases
      .flatMap(r => r.versionCodes)
      .map(c => parseInt(c, 10))
      .filter(n => !isNaN(n));

    return codes.length > 0 ? Math.max(...codes) : null;
  }

  /**
   * Generate the Google Play upload script as a standalone Node.js file.
   * Useful for CI environments that want to run the upload directly.
   */
  static async generateUploadScript(
    opts: PlayStoreDeployOptions,
    outputPath: string
  ): Promise<void> {
    const rolloutLine = opts.rolloutPercentage && opts.rolloutPercentage < 100
      ? `userFraction: ${opts.rolloutPercentage / 100},`
      : '';

    const releaseNotesCode = opts.releaseNotes
      ? `releaseNotes: ${JSON.stringify(opts.releaseNotes)},`
      : '';

    const script = `#!/usr/bin/env node
/**
 * Auto-generated by MobileReleaseX
 * Google Play Store Upload Script
 * Generated: ${new Date().toISOString()}
 *
 * Usage: node ${path.basename(outputPath)}
 * Requires: npm install googleapis
 */

const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

const CONFIG = {
  packageName: '${opts.packageName}',
  serviceAccountPath: path.resolve('${opts.serviceAccountPath}'),
  aabPath: path.resolve('${opts.aabPath}'),
  track: '${opts.track}',
};

async function main() {
  console.log('🚀 MobileReleaseX — Play Store Upload');
  console.log('  Package:', CONFIG.packageName);
  console.log('  Track:  ', CONFIG.track);
  console.log('  Bundle: ', CONFIG.aabPath);
  console.log('');

  const auth = new google.auth.GoogleAuth({
    keyFile: CONFIG.serviceAccountPath,
    scopes: ['https://www.googleapis.com/auth/androidpublisher'],
  });

  const androidpublisher = google.androidpublisher({ version: 'v3', auth });
  const { packageName, aabPath, track } = CONFIG;

  // Create edit
  const edit = await androidpublisher.edits.insert({ packageName });
  const editId = edit.data.id;
  console.log('  ✓ Edit created:', editId);

  // Upload bundle
  const bundle = await androidpublisher.edits.bundles.upload({
    packageName,
    editId,
    media: {
      mimeType: 'application/octet-stream',
      body: fs.createReadStream(aabPath),
    },
  });

  const versionCode = bundle.data.versionCode;
  console.log('  ✓ Bundle uploaded, versionCode:', versionCode);

  // Assign to track
  await androidpublisher.edits.tracks.update({
    packageName,
    editId,
    track,
    requestBody: {
      track,
      releases: [{
        versionCodes: [String(versionCode)],
        status: 'completed',
        ${rolloutLine}
        ${releaseNotesCode}
      }],
    },
  });

  console.log('  ✓ Assigned to track:', track);

  // Commit
  await androidpublisher.edits.commit({ packageName, editId });
  console.log('  ✓ Edit committed — release is live!');
  console.log('');
  console.log('🎉 Successfully uploaded to Play Store!');
  console.log('   Visit: https://play.google.com/console');
}

main().catch(err => {
  console.error('✗ Upload failed:', err.message);
  process.exit(1);
});
`;

    await fs.ensureDir(path.dirname(outputPath));
    await fs.writeFile(outputPath, script, 'utf-8');
    await fs.chmod(outputPath, '755');
  }
}

async function ensureGoogleapis(): Promise<any | null> {
  try {
    return require('googleapis');
  } catch {
    Logger.debug('googleapis not found, attempting install...');
    try {
      const { execa } = await import('execa');
      await execa('npm', ['install', 'googleapis', '--no-save'], { cwd: process.cwd() });
      return require('googleapis');
    } catch {
      return null;
    }
  }
}
