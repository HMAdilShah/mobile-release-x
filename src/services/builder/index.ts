import * as fs from 'fs-extra';
import * as path from 'path';
import { glob } from 'glob';
import { Executor, ExecOptions } from '../../core/executor';
import { Logger } from '../../core/logger';

export type BuildType = 'apk' | 'aab' | 'ios' | 'web';
export type BuildMode = 'release' | 'debug' | 'profile';

export interface BuildOptions {
  type: BuildType;
  mode: BuildMode;
  flavor?: string;
  target?: string;
  obfuscate?: boolean;
  splitDebugInfo?: string;
  dartDefines?: Record<string, string>;
  buildArgs?: string[];
  outputDir: string;
  dryRun?: boolean;
}

export interface BuildResult {
  success: boolean;
  artifactPath?: string;
  artifactName?: string;
  sizeBytes?: number;
  duration: number;
  error?: string;
}

export class BuilderService {

  static async build(opts: BuildOptions): Promise<BuildResult> {
    const start = Date.now();

    try {
      await Executor.requireTool('flutter', 'https://docs.flutter.dev/get-started/install');

      const args = this.buildFlutterArgs(opts);
      Logger.debug(`Flutter command: flutter ${args.join(' ')}`);

      const execOpts: ExecOptions = {
        silent: true,
        timeout: 900_000, // 15 min max
        dryRun: opts.dryRun,
      };

      await Executor.run('flutter', args, execOpts);

      // Find the output artifact
      const artifactPath = await this.findArtifact(opts);
      const artifactName = artifactPath ? path.basename(artifactPath) : undefined;
      let sizeBytes: number | undefined;

      if (artifactPath && await fs.pathExists(artifactPath)) {
        const stat = await fs.stat(artifactPath);
        sizeBytes = stat.size;
      }

      return {
        success: true,
        artifactPath,
        artifactName,
        sizeBytes,
        duration: Date.now() - start,
      };

    } catch (err: any) {
      return {
        success: false,
        error: err.message,
        duration: Date.now() - start,
      };
    }
  }

  static buildFlutterArgs(opts: BuildOptions): string[] {
    const args: string[] = ['build'];

    // Build target
    switch (opts.type) {
      case 'apk': args.push('apk'); break;
      case 'aab': args.push('appbundle'); break;
      case 'ios': args.push('ipa'); break;
      case 'web': args.push('web'); break;
    }

    // Mode
    args.push(`--${opts.mode}`);

    // Flavor
    if (opts.flavor) {
      args.push(`--flavor`, opts.flavor);
    }

    // Target
    if (opts.target) {
      args.push(`--target`, opts.target);
    } else if (opts.flavor) {
      // Default target for flavor
      const defaultTarget = `lib/main_${opts.flavor}.dart`;
      args.push(`--target`, defaultTarget);
    }

    // Obfuscation
    if (opts.obfuscate) {
      args.push('--obfuscate');
      args.push(`--split-debug-info=${opts.splitDebugInfo || 'build/debug-info'}`);
    }

    // Dart defines
    if (opts.dartDefines) {
      Object.entries(opts.dartDefines).forEach(([key, value]) => {
        args.push(`--dart-define=${key}=${value}`);
      });
    }

    // Extra args
    if (opts.buildArgs) {
      args.push(...opts.buildArgs);
    }

    return args;
  }

  static async findArtifact(opts: BuildOptions): Promise<string | undefined> {
    const flavor = opts.flavor || '';
    const flavorCap = flavor ? flavor.charAt(0).toUpperCase() + flavor.slice(1) : '';

    const patterns: Record<BuildType, string[]> = {
      apk: [
        `build/app/outputs/flutter-apk/app-${flavor}-${opts.mode}.apk`,
        `build/app/outputs/flutter-apk/app-${opts.mode}.apk`,
        `build/app/outputs/apk/${flavor}/${opts.mode}/*.apk`,
      ],
      aab: [
        `build/app/outputs/bundle/${flavor}${flavorCap}Release/app-${flavor}-release.aab`,
        `build/app/outputs/bundle/${opts.mode}/*.aab`,
        `build/app/outputs/bundle/**/*.aab`,
      ],
      ios: [
        `build/ios/ipa/*.ipa`,
        `build/ios/archive/*.xcarchive`,
      ],
      web: [
        `build/web/`,
      ],
    };

    for (const pattern of patterns[opts.type]) {
      const matches = await glob(pattern);
      if (matches.length > 0) {
        return matches[0];
      }
    }

    return undefined;
  }

  static async renameAndCopy(
    sourcePath: string,
    outputDir: string,
    version: string,
    flavor: string,
    type: BuildType
  ): Promise<string> {
    await fs.ensureDir(outputDir);

    const timestamp = new Date().toISOString().split('T')[0];
    const targetName = `app-${flavor}-v${version}.${type}`;
    const targetPath = path.join(outputDir, targetName);

    await fs.copy(sourcePath, targetPath, { overwrite: true });
    Logger.debug(`Artifact copied: ${targetPath}`);

    return targetPath;
  }

  static async clean(dryRun = false): Promise<void> {
    await Executor.run('flutter', ['clean'], { silent: true, dryRun });
  }

  static async getDependencies(dryRun = false): Promise<void> {
    await Executor.run('flutter', ['pub', 'get'], { silent: true, dryRun });
  }

  static async runTests(dryRun = false): Promise<{ passed: boolean; output: string }> {
    try {
      const result = await Executor.run('flutter', ['test', '--reporter', 'compact'], {
        silent: true,
        timeout: 300_000,
        dryRun,
      });
      return { passed: true, output: result.stdout };
    } catch (err: any) {
      return { passed: false, output: err.message };
    }
  }

  static formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  static async listArtifacts(outputDir: string): Promise<
    { name: string; path: string; size: string; type: string; modified: Date }[]
  > {
    if (!await fs.pathExists(outputDir)) return [];

    const files = await fs.readdir(outputDir);
    const results = await Promise.all(
      files
        .filter(f => ['.apk', '.aab', '.ipa'].some(ext => f.endsWith(ext)))
        .map(async f => {
          const filePath = path.join(outputDir, f);
          const stat = await fs.stat(filePath);
          const ext = path.extname(f).replace('.', '');
          return {
            name: f,
            path: filePath,
            size: this.formatSize(stat.size),
            type: ext.toUpperCase(),
            modified: stat.mtime,
          };
        })
    );

    return results.sort((a, b) => b.modified.getTime() - a.modified.getTime());
  }
}
