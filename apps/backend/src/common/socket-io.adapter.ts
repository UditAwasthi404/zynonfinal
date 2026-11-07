import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, type ServerOptions } from 'socket.io';

/** Ensures browser clients on :3000 can handshake with the API on :3001. */
export class SocketIoAdapter extends IoAdapter {
  constructor(app: INestApplication) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const serverOptions = {
      ...options,
      cors: {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST'],
      },
    } as ServerOptions;
    return super.createIOServer(port, serverOptions);
  }
}
