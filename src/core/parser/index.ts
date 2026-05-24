import * as fs from 'fs-extra';
import * as path from 'path';
import * as yaml from 'yaml';
import semver from 'semver';
import { Logger } from '../logger';

export interface VersionInfo {
  version: string;        // e.g. "1.2.3"
  buildNumber: number;    // e.g. 45
  full: string;           // e.g. "1.2.3+45"
  source: 'pubspec' | 'gradle' | 'manual';
}

export class VersionParser {
  
  // ── pubspec.yaml (Flutter) ───────────────────────────────────────────────

  static async readPubspec(pubspecPath: string): Promise<VersionInfo | null> {
    const fullPath = path.resolve(process.cwd(), pubspecPath);
    if (!await fs.pathExists(fullPath)) return null;

    const content = await fs.readFile(fullPath, 'utf-8');
    const doc = yaml.parse(content);
    
    if (!doc.version) return null;

    const versionStr = String(doc.version);
    const [versionPart, buildPart] = versionStr.split('+');
    
    return {
      version: versionPart,
      buildNumber: buildPart ? parseInt(buildPart, 10) : 1,
      full: versionStr,
      source: 'pubspec',
    };
  }

  static async writePubspec(pubspecPath: string, version: VersionInfo): Promise<void> {
    const fullPath = path.resolve(process.cwd(), pubspecPath);
    const content = await fs.readFile(fullPath, 'utf-8');
    
    const newVersionStr = `${version.version}+${version.buildNumber}`;
    const updated = content.replace(
      /^version:\s*.+$/m,
      `version: ${newVersionStr}`
    );

    await fs.writeFile(fullPath, updated, 'utf-8');
    Logger.debug(`Updated pubspec.yaml: ${newVersionStr}`);
  }

  // ── build.gradle (Android) ───────────────────────────────────────────────

  static async readGradle(gradlePath: string): Promise<VersionInfo | null> {
    const fullPath = path.resolve(process.cwd(), gradlePath);
    if (!await fs.pathExists(fullPath)) return null;

    const content = await fs.readFile(fullPath, 'utf-8');
    
    const versionNameMatch = content.match(/versionName\s+"([^"]+)"/);
    const versionCodeMatch = content.match(/versionCode\s+(\d+)/);
    
    if (!versionNameMatch) return null;

    const version = versionNameMatch[1];
    const buildNumber = versionCodeMatch ? parseInt(versionCodeMatch[1], 10) : 1;

    return {
      version,
      buildNumber,
      full: `${version}+${buildNumber}`,
      source: 'gradle',
    };
  }

  static async writeGradle(gradlePath: string, version: VersionInfo): Promise<void> {
    const fullPath = path.resolve(process.cwd(), gradlePath);
    let content = await fs.readFile(fullPath, 'utf-8');
    
    content = content.replace(
      /versionName\s+"[^"]+"/,
      `versionName "${version.version}"`
    );
    content = content.replace(
      /versionCode\s+\d+/,
      `versionCode ${version.buildNumber}`
    );

    await fs.writeFile(fullPath, content, 'utf-8');
    Logger.debug(`Updated build.gradle: ${version.version} (${version.buildNumber})`);
  }

  // ── Version bump logic ───────────────────────────────────────────────────

  static bump(current: VersionInfo, type: 'major' | 'minor' | 'patch'): VersionInfo {
    const bumped = semver.inc(current.version, type);
    if (!bumped) throw new Error(`Invalid version: ${current.version}`);

    return {
      version: bumped,
      buildNumber: current.buildNumber + 1,
      full: `${bumped}+${current.buildNumber + 1}`,
      source: current.source,
    };
  }

  static setVersion(current: VersionInfo, newVersion: string): VersionInfo {
    if (!semver.valid(newVersion)) {
      throw new Error(`Invalid semver version: ${newVersion}`);
    }

    return {
      version: newVersion,
      buildNumber: current.buildNumber + 1,
      full: `${newVersion}+${current.buildNumber + 1}`,
      source: current.source,
    };
  }

  static validate(version: string): boolean {
    return !!semver.valid(version);
  }

  static compare(a: string, b: string): number {
    return semver.compare(a, b);
  }
}
