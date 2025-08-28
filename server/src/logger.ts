import { LoggerService, Injectable, LogLevel } from '@nestjs/common';
import pino, { StreamEntry } from 'pino';
import PinoPretty from 'pino-pretty';

/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
@Injectable()
export class PinoLogger implements LoggerService {
  private readonly baseLogger: pino.Logger;
  private childLoggers: Record<string, pino.Logger> = {};

  constructor() {
    const customHooks = PinoLogger.hooks;
    const isDev = process.env.NODE_ENV !== 'production';
    const streams: StreamEntry[] = [];

    if (isDev) {
      streams.push({
        level: 'trace',
        stream: PinoPretty({
          sync: true,
          colorize: true,
          colorizeObjects: true,
          errorLikeObjectKeys: ['err', 'error'],
          ignore: 'pid,hostname',
        }),
      });
    }

    if (!isDev) {
      streams.push({
        level: 'trace',
        stream: pino.destination(1),
      });
    }

    this.baseLogger = pino(
      {
        hooks: customHooks,
        timestamp: isDev,
        level: 'trace',
        nestedKey: 'context',
        messageKey: 'msg',
        formatters: {
          bindings: () => {
            return {};
          },
          level: (label) => {
            return { level: label.toUpperCase() };
          },
        },
        serializers: {
          err: pino.stdSerializers.err,
          error: pino.stdSerializers.err,
        },
      },
      pino.multistream(streams),
    );
  }

  static get hooks() {
    const hooks: pino.LoggerOptions<never, boolean>['hooks'] = {
      logMethod(inputArgs, method) {
        return method.apply(this, inputArgs);
      },
    };
    return hooks;
  }

  static get prettyTransport() {
    return {
      target: 'pino-pretty',
      options: {
        colorize: true,
        ignore: 'pid,hostname',
        customColors: {
          default: 'white',
          60: 'bgRed',
          50: 'red',
          40: 'yellow',
          30: 'green',
          20: 'blue',
          10: 'gray',
          message: 'reset',
          greyMessage: 'gray',
        },
      },
    };
  }

  log(message: string, ...optionalParams: any[]) {
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.info({ ...context }, message);
  }

  error(message: any, ...optionalParams: any[]) {
    // console.debug('on Error', { message, optionalParams });
    const parsedMessage =
      message instanceof Error ? pino.stdSerializers.err(message) : message;
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.error({ ...context }, parsedMessage);
  }

  warn(message: any, ...optionalParams: any[]) {
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.warn({ ...context }, message);
  }

  debug(message: any, ...optionalParams: any[]) {
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.debug({ ...context }, message);
  }

  verbose(message: any, ...optionalParams: any[]) {
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.trace({ ...context }, message);
  }

  fatal(message: any, ...optionalParams: any[]) {
    const { name, context } = this.parseOptionalParams(optionalParams);
    const child = this.getOrCreateChildLogger(name);
    child.fatal({ ...context }, message);
  }

  private parseOptionalParams(args: any[]): {
    name: string;
    context?: object;
  } {
    if (args.length === 0) return { name: 'BaseLogger' };
    if (args.length > 1) {
      const name = args.pop();
      const context = Object.assign({}, ...args);
      return { name, context };
    }
    const arg = args[0];
    if (typeof arg === 'string') {
      return {
        name: arg,
      };
    }
    return {
      name: 'BaseLogger',
      context: arg,
    };
  }

  private getOrCreateChildLogger(name: string): pino.Logger {
    if (this.childLoggers[name]) {
      return this.childLoggers[name];
    }

    const child = this.baseLogger.child({ name });
    this.childLoggers[name] = child;
    return child;
  }

  setLogLevels(levels: LogLevel[]) {
    if (levels.includes('debug')) this.baseLogger.level = 'debug';
    else if (levels.includes('verbose')) this.baseLogger.level = 'trace';
    else if (levels.includes('warn')) this.baseLogger.level = 'warn';
    else if (levels.includes('error')) this.baseLogger.level = 'error';
    else this.baseLogger.level = 'info';
  }
}
