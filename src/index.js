import { createServer } from './server.js';

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '127.0.0.1';
const server = createServer();

server.listen(port, host, () => {
  const address = server.address();
  const boundPort = typeof address === 'object' && address ? address.port : port;
  const boundHost = typeof address === 'object' && address ? address.address : host;
  console.log(`Server listening at http://${boundHost}:${boundPort}`);
});
