// npm start / npm run web: starts Expo without the "use another port?" prompt.
// If port 8081 runs an older copy of this app, it is restarted there; if
// another program uses it, the next free port is used. Expo runs through node
// directly so Ctrl+C exits cleanly on Windows.
// Options: --web, --dry-run; APP_PORT overrides the first port tried.
import { execSync, spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';

const FIRST_PORT = Number(process.env.APP_PORT) || 8081;
const openInBrowser = process.argv.includes('--web');
const dryRun = process.argv.includes('--dry-run');
const projectFolder = path.basename(process.cwd()).toLowerCase(); // "funrun-tracker"
const isWindows = process.platform === 'win32';

// True when no program is listening on the port.
function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port);
  });
}

// The process id of the program listening on the port, or null.
function findListeningProcess(port) {
  try {
    if (isWindows) {
      // Lines look like: "TCP    [::]:8081    [::]:0    LISTENING    4568"
      const output = execSync('netstat -ano', { encoding: 'utf8' });
      for (const line of output.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts[0] === 'TCP' && parts[3] === 'LISTENING' && parts[1].endsWith(`:${port}`)) {
          return Number(parts[4]);
        }
      }
      return null;
    }
    const output = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, { encoding: 'utf8' }).trim();
    return output ? Number(output.split('\n')[0]) : null;
  } catch {
    return null;
  }
}

// Command line of a process, used to recognize this app's Expo server.
function commandOf(processId) {
  try {
    if (isWindows) {
      return execSync(
        `powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${processId}').CommandLine"`,
        { encoding: 'utf8' }
      ).trim();
    }
    return execSync(`ps -o command= -p ${processId}`, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function stopProcess(processId) {
  if (isWindows) execSync(`taskkill /PID ${processId} /T /F`, { stdio: 'ignore' });
  else process.kill(processId, 'SIGTERM');
}

async function waitUntilFree(port, maxMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (await isPortFree(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function choosePort() {
  if (await isPortFree(FIRST_PORT)) return FIRST_PORT;

  const processId = findListeningProcess(FIRST_PORT);
  const command = processId ? commandOf(processId).toLowerCase() : '';
  const isThisApp = command.includes('expo') && command.includes(projectFolder);

  if (isThisApp) {
    console.log(`The app is already running (process ${processId}), probably in another terminal.`);
    console.log('Stopping that copy and starting a fresh one here...');
    if (dryRun) return FIRST_PORT;
    stopProcess(processId);
    if (await waitUntilFree(FIRST_PORT)) return FIRST_PORT;
    console.log(`Port ${FIRST_PORT} did not free up in time.`);
  } else {
    console.log(`Port ${FIRST_PORT} is used by another program${processId ? ` (process ${processId})` : ''}.`);
  }

  for (let port = FIRST_PORT + 1; port < FIRST_PORT + 20; port += 1) {
    if (await isPortFree(port)) {
      console.log(`Using port ${port} instead: the app will be at http://localhost:${port}`);
      return port;
    }
  }
  throw new Error(`No free port between ${FIRST_PORT} and ${FIRST_PORT + 19}.`);
}

const port = await choosePort();
const expoCli = path.join(process.cwd(), 'node_modules', 'expo', 'bin', 'cli');
const args = [expoCli, 'start', '--port', String(port)];
if (openInBrowser) args.push('--web');

if (dryRun) {
  console.log(`Would run: node ${args.join(' ')}`);
  process.exit(0);
}

const expo = spawn(process.execPath, args, { stdio: 'inherit' });
// Ctrl+C goes straight to Expo; wait for it to exit.
process.on('SIGINT', () => {});
expo.on('exit', (code) => process.exit(code ?? 0));
