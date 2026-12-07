
import 'dotenv/config';
import { setServers } from 'node:dns';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { configureSocket } from './config/socket.js';

// Configure Google DNS for Node.js
setServers(['8.8.8.8', '8.8.4.4']);

const port = Number(process.env.PORT) || 5000;
const app = createApp();
const httpServer = createServer(app);
const io = configureSocket(httpServer);

app.set('io', io);

try {
  await connectDatabase();

  httpServer.listen(port, () => {
    console.info(`FarmConnect API listening on port ${port}`);
  });
} catch (error) {
  console.error('Unable to start FarmConnect API:', error);
  process.exitCode = 1;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    httpServer.close(() => {
      io.close();
      process.exit(0);
    });
  });
}
