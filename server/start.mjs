// Starts SnakeHeads on this computer: `npm start`.
import { spawn } from 'node:child_process';
import { get } from 'node:http';
import { createServer, HOST } from './server.mjs';

const port = Number(process.env.PORT) || 5757;
const url = `http://${HOST}:${port}`;
const server = createServer({ port });

const open = () => {
  if (process.argv.includes('--no-open')) return;
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
};
/** Whether what answers there is SnakeHeads, and not another program. */
const isOurs = () =>
  new Promise((resolve) => {
    const ask = get(url, { timeout: 3000 }, (r) => {
      let page = '';
      r.on('data', (x) => (page += x)).on('end', () => resolve(r.statusCode === 200 && page.includes('<title>SnakeHeads')));
    });
    ask.on('timeout', () => ask.destroy()).on('error', () => resolve(false));
  });

server.on('error', async (e) => {
  if (e.code === 'EADDRINUSE') {
    if (await isOurs()) {
      console.log(`\n  SnakeHeads is already open in another window: ${url}\n  SnakeHeads ya está abierta en otra ventana: ${url}\n`);
      open();
      return;
    }
    console.error(`\nSnakeHeads may already be open: ${url}\nPuede que SnakeHeads ya esté abierto: ${url}\n`);
  } else console.error(`Could not start / No se pudo iniciar (${e.code ?? 'error'})`);
  process.exit(1);
});

server.listen(port, HOST, () => {
  console.log(`\n  SnakeHeads: ${url}\n\n  Only this computer can open it. Close it with Ctrl+C.\n  Solo este computador puede abrirla. Ciérrala con Ctrl+C.\n`);
  open();
});
