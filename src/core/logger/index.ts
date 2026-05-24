import chalk from 'chalk';
import figures from 'figures';

export class Logger {
  private static verbose = false;

  static setVerbose(v: boolean): void {
    this.verbose = v;
  }

  static info(msg: string): void {
    console.log(`${chalk.cyan(figures.info)} ${msg}`);
  }

  static success(msg: string): void {
    console.log(`${chalk.green(figures.tick)} ${chalk.green(msg)}`);
  }

  static warning(msg: string): void {
    console.log(`${chalk.yellow(figures.warning)} ${chalk.yellow(msg)}`);
  }

  static error(msg: string): void {
    console.error(`${chalk.red(figures.cross)} ${chalk.red(msg)}`);
  }

  static debug(msg: string): void {
    if (this.verbose) {
      console.log(`${chalk.gray('[debug]')} ${chalk.gray(msg)}`);
    }
  }

  static step(step: number, total: number, msg: string): void {
    const badge = chalk.bgBlue.white(` ${step}/${total} `);
    console.log(`\n${badge} ${chalk.bold(msg)}`);
  }

  static section(title: string): void {
    console.log(`\n${chalk.bold.underline(title)}`);
  }

  static dim(msg: string): void {
    console.log(chalk.dim(msg));
  }

  static blank(): void {
    console.log('');
  }

  static divider(): void {
    console.log(chalk.dim('─'.repeat(50)));
  }

  static badge(label: string, value: string, color: 'green' | 'blue' | 'yellow' | 'red' | 'cyan' = 'blue'): void {
    const colors = { green: chalk.green, blue: chalk.blue, yellow: chalk.yellow, red: chalk.red, cyan: chalk.cyan };
    const colorFn = colors[color];
    console.log(`  ${chalk.dim(label + ':')} ${colorFn(value)}`);
  }

  static table(rows: { label: string; value: string; status?: 'ok' | 'warn' | 'error' }[]): void {
    rows.forEach(({ label, value, status }) => {
      const icon = status === 'ok' ? chalk.green(figures.tick) :
                   status === 'warn' ? chalk.yellow(figures.warning) :
                   status === 'error' ? chalk.red(figures.cross) : ' ';
      console.log(`  ${icon} ${chalk.dim(label.padEnd(25))} ${chalk.white(value)}`);
    });
  }
}

export { Logger as log };
