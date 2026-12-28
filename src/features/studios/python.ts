import 'server-only';
import { spawn } from 'node:child_process';
import path from 'node:path';

const MAX_ANSWER = 40_000_000;

// A problem that is explained to the owner.
export class JobProblem extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}

function start(job: string, input: unknown, seconds: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const python = process.env.PYTHON?.trim() || (process.platform === 'win32' ? 'python' : 'python3');
    // Only what the jobs need: no database address or key.
    const keep = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'SYSTEMROOT', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PATHEXT', 'COMSPEC'];
    const env = Object.fromEntries(keep.flatMap(k => (process.env[k] === undefined ? [] : [[k, process.env[k]]]))) as unknown as NodeJS.ProcessEnv;
    const child = spawn(/* turbopackIgnore: true */ python, ['-B', path.join(/* turbopackIgnore: true */ process.cwd(), 'python', 'run.py'), job], { env: { ...env, PYTHONUTF8: '1' }, windowsHide: true });
    const out: Buffer[] = [];
    let size = 0, errors = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), seconds * 1000);
    child.stdout.on('data', (d: Buffer) => {
      size += d.length;
      if (size > MAX_ANSWER) child.kill('SIGKILL');
      else out.push(d);
    });
    child.stderr.on('data', (d: Buffer) => { errors = (errors + d.toString()).slice(-2000); });
    child.on('error', error => {
      clearTimeout(timer);
      console.error('Python did not start:', error.message);
      reject(new JobProblem('Python was not found on the server. On a computer, set PYTHON in .env and restart the site.'));
    });
    child.on('close', code => {
      clearTimeout(timer);
      const missing = /ModuleNotFoundError: No module named '([\w.]+)'/.exec(errors)?.[1];
      if (missing) return reject(new JobProblem(`Python has no "${missing}" package. On a computer, set PYTHON in .env to a Python that has it and restart the site.`));
      if (/Inkscape.*FileNotFoundError|FileNotFoundError.*(inkscape|WinError 2)/is.test(errors)) return reject(new JobProblem('Inkscape was not found on the server.'));
      if (code === null || /died with <Signals|MemoryError/.test(errors)) {
        console.error(`The job "${job}" was stopped:`, errors.trim().split('\n').at(-1));
        return reject(new JobProblem('The server stopped the job: it took too long or ran out of memory. Check the memory of the service.'));
      }
      if (code !== 0) return reject(new Error(`The job "${job}" failed (${code ?? 'stopped'}): ${errors.trim().split('\n').at(-1) ?? ''}`));
      try {
        const answer = JSON.parse(Buffer.concat(out).toString('utf8')) as { problem?: string };
        if (answer.problem) reject(new JobProblem(answer.problem));
        else resolve(answer);
      } catch (error) {
        reject(error as Error);
      }
    });
    child.stdin.on('error', () => {}); // the job ended before reading everything
    child.stdin.end(JSON.stringify(input));
  });
}

// Inkscape needs a lot of memory, so laser files are made one at a time.
let last: Promise<unknown> = Promise.resolve();
export function job<T>(name: 'streets' | 'maplink' | 'lamp' | 'laser', input: unknown): Promise<T> {
  if (name !== 'laser') return start(name, input, 200) as Promise<T>;
  const mine = last.then(() => start(name, input, 280));
  last = mine.catch(() => {});
  return mine as Promise<T>;
}
