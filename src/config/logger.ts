import crypto from 'node:crypto';
import pino, { type LoggerOptions } from 'pino';
import pinoHttp, { type Options as PinoHttpOptions } from 'pino-http';
import { brand } from './brand';
import { env } from './env';

// Stable, lower-kebab-case slug derived from the brand. Used as the `service`
// tag on every structured log so dashboards can filter by app.
const serviceTag = `${brand.shortName.toLowerCase().replace(/\s+/g, '-')}-api`;

// Pretty in dev/test (when not silent), JSON in prod.
const baseOptions: LoggerOptions = {
  level: env.LOG_LEVEL,
  base: { service: serviceTag, env: env.NODE_ENV },
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'req.body.password',
      'req.body.token',
      '*.password',
      '*.passwordHash',
    ],
    censor: '[redacted]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
};

const transport =
  !env.isProd && env.LOG_LEVEL !== 'silent'
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss.l',
          ignore: 'pid,hostname,service,env',
        },
      }
    : undefined;

export const logger = pino({
  ...baseOptions,
  ...(transport ? { transport } : {}),
});

const REQUEST_ID_HEADER = 'x-request-id';

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers[REQUEST_ID_HEADER];
    const id =
      typeof incoming === 'string' && incoming.length > 0 && incoming.length <= 64
        ? incoming
        : crypto.randomUUID();
    res.setHeader(REQUEST_ID_HEADER, id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customSuccessMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
  customErrorMessage: (req, res, err) =>
    `${req.method} ${req.url} -> ${res.statusCode} (${err.name})`,
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
} as PinoHttpOptions);
