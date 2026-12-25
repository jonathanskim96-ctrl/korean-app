/// <reference types="node" />
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

const run = (port: number) => new Promise<number>((done) => {
  execFile(process.execPath, ['scripts/check-port.mjs', String(port)], (e) => done(e ? Number(e.code) : 0));
});

async function serving(body: string): Promise<[number, () => void]> {
  const server = createServer((_q, res) => res.end(body));
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
  return [(server.address() as AddressInfo).port, () => server.close()];
}

describe('starter', () => {
  it('tells a free port, this app, and something else apart', async () => {
    const [app, stopApp] = await serving('<title>Korean App</title>');
    const [other, stopOther] = await serving('<title>Other</title>');
    expect(await run(app)).toBe(10);
    expect(await run(other)).toBe(11);
    stopApp();
    stopOther();
    expect(await run(app)).toBe(0);
  });
  it('keeps CRLF, and checks Node, the lock file, and the port', () => {
    const bat = readFileSync('start-app.bat', 'utf8');
    expect(bat.split('\n').slice(0, -1).every((l) => l.endsWith('\r'))).toBe(true);
    for (const part of ['process.versions.node', 'fc /b', 'scripts\\check-port.mjs', 'already running']) expect(bat).toContain(part);
    expect(JSON.parse(readFileSync('package.json', 'utf8')).engines.node).toBeTruthy();
  });
  it('says which Node versions work', () => {
    const bat = readFileSync('start-app.bat', 'utf8');
    const echo = bat.split('\r\n').find((l) => l.includes('Node.js is too old'))!;
    for (const part of ['22.12 or newer', 'any version 24', '26 or newer', "Versions 23 and 25 don't work."]) {
      expect(echo).toContain(part);
    }
    expect(echo).not.toMatch(/[()&|<>^]/); // these would break the line inside the block
  });
});
