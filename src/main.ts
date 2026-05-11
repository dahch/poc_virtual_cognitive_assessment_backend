import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Use ws instead of socket.io
  app.useWebSocketAdapter(new WsAdapter(app));
  // Run on 3001/3002 to avoid conflict with the frontend
  await app.listen(process.env.PORT ?? 3002);
}
bootstrap();
