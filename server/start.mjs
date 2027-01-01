// Starts SnakeHeads on this computer: `npm start`.
import { spawn } from 'node:child_process';
import { createServer, HOST } from './server.mjs';

const port = Number(process.env.PORT) || 5757;
const url = `http://${HOST}:${port}`;
const server = createServer({ port });

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\nSnakeHeads may already be open: ${url}\nPuede que SnakeHeads ya esté abierto: ${url}\n`);
  } else console.error(`Could not start / No se pudo iniciar (${e.code ?? 'error'})`);
  process.exit(1);
});

server.listen(port, HOST, () => {
  console.log(`\n  SnakeHeads: ${url}\n\n  Only this computer can open it. Close it with Ctrl+C.\n  Solo este computador puede abrirla. Ciérrala con Ctrl+C.\n`);
  if (process.argv.includes('--no-open')) return;
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
});
