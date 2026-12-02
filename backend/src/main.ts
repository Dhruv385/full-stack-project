import 'dotenv/config'; // must stay first, so env vars exist before other modules read them
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { EnvService } from './common/env/env.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const env = app.get(EnvService);

  app.use(cookieParser()); // lets us read req.cookies
  app.enableCors({
    origin: env.get('FRONTEND_ORIGIN') ?? 'http://localhost:5175',
    credentials: true, // required so the browser sends and accepts cookies cross-origin
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  await app.listen(env.getNumber('PORT', 3001), '127.0.0.1');
}
bootstrap();
