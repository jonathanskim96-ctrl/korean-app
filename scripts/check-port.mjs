// Exit code: 0 the port is free, 10 this app is already serving it, 11 something else holds it.
import net from 'node:net';

const port = Number(process.argv[2] ?? 5317);

const taken = await new Promise((done) => {
  const socket = net.connect({ host: 'localhost', port, autoSelectFamily: true });
  socket.once('connect', () => { socket.destroy(); done(true); });
  socket.once('error', () => done(false));
  socket.setTimeout(2000, () => { socket.destroy(); done(true); });
});

if (taken) {
  let ours = false;
  try {
    const page = await fetch(`http://localhost:${port}`, { signal: AbortSignal.timeout(3000), headers: { connection: 'close' } });
    ours = (await page.text()).includes('<title>Korean App</title>');
  } catch { /* not a web server, or not answering */ }
  process.exitCode = ours ? 10 : 11;
}
