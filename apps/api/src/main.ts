import 'reflect-metadata';
import { ConsoleLogger, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { correlateRequest, HttpErrorFilter } from './common/http.js';
import type { Environment } from './config/environment.js';

export async function createApp() {
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json: true }),
    abortOnError: false,
  });
  const config = app.get(ConfigService<Environment, true>);

  app.setGlobalPrefix('api/v1');
  app.use(correlateRequest);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    exposedHeaders: ['X-Request-ID'],
  });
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
        error instanceof Error &&
        error.message.startsWith('Invalid or missing environment variables:')
          ? error.message
          : 'API startup failed';
      new Logger('Bootstrap').error(message);
      process.exitCode = 1;
    });
}
