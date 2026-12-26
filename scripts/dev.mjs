import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function startProcess(label, args) {
  const child = spawn(npmCmd, args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });

  const prefix = (chunk, stream) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (i === lines.length - 1 && lines[i] === '') continue;
      stream.write(`[${label}] ${lines[i]}\n`);
    }
  };

  child.stdout.on('data', (d) => prefix(d, process.stdout));
  child.stderr.on('data', (d) => prefix(d, process.stderr));
  return child;
}

async function waitForBackend(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // backend still booting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

const server = startProcess('server', ['--prefix', 'server', 'run', 'dev']);
let client = null;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (client && !client.killed) client.kill();
  if (server && !server.killed) server.kill();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

server.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev] server exited with code ${code ?? 0}`);
    shutdown(code ?? 1);
  }
});

const ready = await waitForBackend('http://127.0.0.1:4000/api/health');
if (!ready) {
  console.warn('[dev] backend health check timed out; starting client anyway');
}

if (!shuttingDown) {
  client = startProcess('client', ['--prefix', 'client', 'run', 'dev']);
  client.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 0);
    }
  });
}
