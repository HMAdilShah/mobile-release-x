import * as path from 'path';
import { Logger } from '../core/logger';
import { MrxConfig } from '../core/config';

// ── Plugin contract ────────────────────────────────────────────────────────

export interface ReleaseContext {
  version: string;
  buildNumber: number;
  environment: string;
  flavor: string;
  artifacts: string[];
  config: MrxConfig;
  dryRun: boolean;
}

export interface BuildContext {
  type: 'apk' | 'aab' | 'ios' | 'web';
  flavor: string;
  mode: string;
  artifactPath?: string;
  sizeBytes?: number;
  config: MrxConfig;
  dryRun: boolean;
}

export interface DeployContext {
  platform: 'firebase' | 'playstore' | 'appstore' | 'custom';
  track?: string;
  artifactPath: string;
  version: string;
  config: MrxConfig;
  dryRun: boolean;
}

export interface MrxPlugin {
  /** Plugin name — must match npm package name */
  name: string;
  /** Semver version */
  version: string;
  /** Human-readable description */
  description?: string;

  hooks: {
    /** Runs before the full release pipeline begins */
    beforeRelease?: (ctx: ReleaseContext) => Promise<void>;
    /** Runs after a successful release */
    afterRelease?: (ctx: ReleaseContext) => Promise<void>;
    /** Runs if the release fails */
    onReleaseFailed?: (ctx: ReleaseContext, error: Error) => Promise<void>;

    /** Runs before building artifacts */
    beforeBuild?: (ctx: BuildContext) => Promise<void>;
    /** Runs after a successful build */
    afterBuild?: (ctx: BuildContext) => Promise<void>;

    /** Runs before deploying */
    beforeDeploy?: (ctx: DeployContext) => Promise<void>;
    /** Runs after a successful deploy */
    afterDeploy?: (ctx: DeployContext) => Promise<void>;
  };
}

// ── Plugin registry ────────────────────────────────────────────────────────

class PluginRegistry {
  private plugins: MrxPlugin[] = [];

  async load(pluginNames: string[]): Promise<void> {
    for (const name of pluginNames) {
      try {
        const pluginPath = this.resolvePlugin(name);
        const mod = require(pluginPath);
        const plugin: MrxPlugin = mod.default || mod;

        if (!plugin.name || !plugin.hooks) {
          Logger.warning(`Plugin "${name}" is missing required fields (name, hooks)`);
          continue;
        }

        this.plugins.push(plugin);
        Logger.debug(`Plugin loaded: ${plugin.name} v${plugin.version}`);
      } catch (err: any) {
        Logger.warning(`Could not load plugin "${name}": ${err.message}`);
      }
    }
  }

  private resolvePlugin(name: string): string {
    // Try local node_modules first, then global
    const attempts = [
      path.resolve(process.cwd(), 'node_modules', name),
      name, // let Node.js resolve from global
    ];

    for (const attempt of attempts) {
      try {
        require.resolve(attempt);
        return attempt;
      } catch {
        continue;
      }
    }

    throw new Error(`Plugin not found: ${name}\n  Install with: npm install ${name}`);
  }

  async run(hook: keyof MrxPlugin['hooks'], ctx: any): Promise<void> {
    for (const plugin of this.plugins) {
      const fn = plugin.hooks[hook] as ((ctx: any) => Promise<void>) | undefined;
      if (fn) {
        try {
          Logger.debug(`Plugin hook: ${plugin.name}::${hook}`);
          await fn(ctx);
        } catch (err: any) {
          Logger.warning(`Plugin "${plugin.name}" hook "${hook}" failed: ${err.message}`);
        }
      }
    }
  }

  list(): MrxPlugin[] {
    return [...this.plugins];
  }

  count(): number {
    return this.plugins.length;
  }
}

export const pluginRegistry = new PluginRegistry();

// ── Built-in plugin stubs (installed separately as npm packages) ────────────

/**
 * Slack notification plugin stub.
 * Install: npm install mobile-release-x-slack
 */
export const SlackPluginConfig = {
  packageName: 'mobile-release-x-slack',
  description: 'Send release notifications to Slack',
  configKey: 'slack',
  exampleConfig: {
    slack: {
      webhookUrl: 'https://hooks.slack.com/services/...',
      channel: '#releases',
      mentionOn: ['production'],
    },
  },
};

/**
 * Sentry plugin stub.
 * Install: npm install mobile-release-x-sentry
 */
export const SentryPluginConfig = {
  packageName: 'mobile-release-x-sentry',
  description: 'Create Sentry releases and upload source maps',
  configKey: 'sentry',
  exampleConfig: {
    sentry: {
      org: 'my-org',
      project: 'my-app',
      authToken: 'SENTRY_AUTH_TOKEN',
    },
  },
};

/**
 * Discord plugin stub.
 * Install: npm install mobile-release-x-discord
 */
export const DiscordPluginConfig = {
  packageName: 'mobile-release-x-discord',
  description: 'Post release announcements to Discord',
  configKey: 'discord',
  exampleConfig: {
    discord: {
      webhookUrl: 'https://discord.com/api/webhooks/...',
      embedColor: '#00D4FF',
    },
  },
};
