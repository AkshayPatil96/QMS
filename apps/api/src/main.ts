import 'reflect-metadata';
import { ConsoleLogger, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import {
  correlateRequest,
  HttpErrorFilter,
  visitorAddress,
} from './common/http.js';
import { configurationError, type Environment } from './config/environment.js';

const websiteDraft = /\/organizations\/[^/]+\/website\/draft$/;
const whatsappWebhook = /\/whatsapp\/webhook(\?|$)/;

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({ json: true }),
    abortOnError: false,
  });
  const config = app.get(ConfigService<Environment, true>);

  app.setGlobalPrefix('api/v1');
  app.use(correlateRequest);
  const ipHeader = config.get('CLIENT_IP_HEADER', { infer: true });
  if (ipHeader) app.use(visitorAddress(ipHeader));
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    exposedHeaders: ['X-Request-ID'],
  });
  // Meta signs the bytes it sends, up to 3 MB, so they stay as they are.
  app.useBodyParser('raw', {
    limit: '3mb',
    type: ({ url }) => whatsappWebhook.test(url ?? ''),
  });
  // A website draft can be larger than the 100 KB that every other route allows.
  app.useBodyParser('json', {
    limit: '600kb',
    type: ({ url, headers }) =>
      websiteDraft.test(url ?? '') &&
      !!headers['content-type']?.startsWith('application/json'),
  });
  app.useBodyParser('json');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    const definition = new DocumentBuilder()
      .setTitle('QMS API')
      .setVersion('1')
      .build();
    SwaggerModule.setup(
      'docs',
      app,
      () => SwaggerModule.createDocument(app, definition),
      { useGlobalPrefix: true },
    );
  }

  return app;
}

if (import.meta.main) {
  void createApp()
    .then((app) =>
      app.listen(
        app
          .get(ConfigService<Environment, true>)
          .get('API_PORT', { infer: true }),
      ),
    )
    .catch((error: unknown) => {
      const message =
        error instanceof Error && error.message.startsWith(configurationError)
          ? error.message
          : 'API startup failed';
      new Logger('Bootstrap').error(message);
      process.exitCode = 1;
    });
}
