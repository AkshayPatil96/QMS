import { randomUUID } from 'node:crypto';
import { STATUS_CODES } from 'node:http';
import { isIP } from 'node:net';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@qms/types';
import type { NextFunction, Request, Response } from 'express';
import type { ApiRequest } from './access.js';

const requestLogger = new Logger('HTTP');

export function correlateRequest(
  request: ApiRequest,
  response: Response,
  next: NextFunction,
) {
  request.requestId = randomUUID();
  response.setHeader('X-Request-ID', request.requestId);
  const started = performance.now();
  response.once('finish', () => {
    requestLogger.log({
      requestId: request.requestId,
      method: request.method,
      statusCode: response.statusCode,
      durationMs: Math.round(performance.now() - started),
    });
  });
  next();
}

/**
 * One IPv6 connection gets a whole /64 network, so counting single addresses would
 * let a visitor pass every limit by switching between them.
 */
function visitorNetwork(address: string) {
  if (isIP(address) === 4) return address;
  // The URL parser gives every spelling of an address the same short form.
  const short = new URL(`http://[${address.split('%')[0]}]`).hostname.slice(
    1,
    -1,
  );
  const ipv4 = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(short);
  if (ipv4)
    return ipv4
      .slice(1)
      .map((group) => parseInt(group, 16))
      .flatMap((group) => [group >> 8, group & 255])
      .join('.');
  const [start = [], end] = short
    .split('::')
    .map((part) => (part ? part.split(':') : []));
  const zeros = end ? 8 - start.length - end.length : 0;
  const groups = [...start, ...Array<string>(zeros).fill('0'), ...(end ?? [])];
  return `${groups.slice(0, 4).join(':')}::/64`;
}

/**
 * Behind a host's proxy every request comes from the proxy, so all visitors would
 * share one rate limit. This makes request.ip the visitor the proxy reports.
 */
export const visitorAddress =
  (header: string) =>
  (request: Request, _response: Response, next: NextFunction) => {
    const address = request.get(header);
    if (address && isIP(address))
      Object.defineProperty(request, 'ip', { value: visitorNetwork(address) });
    next();
  };

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<ApiRequest>();
    const response = http.getResponse<Response>();
    if (response.headersSent) return;

    const statusCode = error instanceof HttpException ? error.getStatus() : 500;
    let message: ApiError['message'] =
      STATUS_CODES[statusCode] ?? 'Request failed';

    if (statusCode >= 500) {
      this.logger.error({
        requestId: request.requestId,
        statusCode,
        errorType: error instanceof Error ? error.name : 'Unknown',
      });
    } else if (error instanceof HttpException) {
      const details = error.getResponse();
      const candidate =
        typeof details === 'string'
          ? details
          : 'message' in details
            ? details.message
            : undefined;
      if (
        typeof candidate === 'string' ||
        (Array.isArray(candidate) &&
          candidate.every((item) => typeof item === 'string'))
      ) {
        message = candidate;
      }
    }

    const body: ApiError = {
      statusCode,
      message,
      requestId: request.requestId,
    };
    response.status(statusCode).json(body);
  }
}
