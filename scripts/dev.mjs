import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const python = process.env.PYTHON || 'python';
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL || 'sqlite:///./local-preview.db',
  JWT_SECRET: process.env.JWT_SECRET || 'local-preview-secret-change-before-deploying',
  REFRESH_PEPPER: process.env.REFRESH_PEPPER || 'local-preview-refresh-pepper-not-for-production',
  CORS_ORIGINS: 'http://localhost:7100,http://127.0.0.1:7100',
};

const children = [];
function run(command, commandArgs, options = {}) {
  const child = spawn(command, commandArgs, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
    ...options,
  });
  children.push(child);
  return child;
}

run(python, ['-m', 'uvicorn', 'backend.app.main:app', '--host', '127.0.0.1', '--port', '8000']);
run(process.execPath, ['node_modules/vite/bin/vite.js', ...args]);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 250);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
for (const child of children) child.on('exit', (code) => { if (!stopping && code) stop(code); });
