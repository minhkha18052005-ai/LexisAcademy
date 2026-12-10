import { spawn, spawnSync } from 'node:child_process';
import process from 'node:process';

function configureContainerDatabaseUrl() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to start the backend container');
  }

  const url = new URL(connectionString);
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    url.hostname = 'postgres';
  }
  process.env.DATABASE_URL = url.toString();
}

try {
  configureContainerDatabaseUrl();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid database configuration');
  process.exit(1);
}

const mode = process.argv[2] ?? 'serve';

if (mode === 'migrate') {
  const result = spawnSync('npm', ['run', 'db:migrate'], {
    stdio: 'inherit',
    env: process.env,
  });
  process.exit(result.status ?? 1);
}

if (mode !== 'serve') {
  console.error('Container mode must be either "migrate" or "serve"');
  process.exit(2);
}

const server = spawn(process.execPath, ['dist/main.js'], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}

server.on('error', () => {
  console.error('Could not start the backend process');
  process.exit(1);
});

server.on('exit', (code) => process.exit(code ?? 1));
