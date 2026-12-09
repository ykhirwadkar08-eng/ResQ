import { spawn } from 'node:child_process';

const children = [];

function start(name, command, args) {
  const proc = spawn(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  children.push(proc);
  return proc;
}

start('api', 'node', ['server/index.js']);
start('vite', 'npx', ['vite', '--port', '5173']);

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
