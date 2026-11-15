// Smoke test (run by `pnpm smoke` after `pnpm build`): boots the BUILT server and exercises it end to end over
// real HTTP. Plain Node, no test framework; the first failure ends the run with a non-zero exit code.
//
//   node scripts/smoke.mjs                       all eight steps against a server this script starts and stops
//   node scripts/smoke.mjs --api-only <origin>   steps 3-6 only, against a server that is already running with
//                                                DEV_AUTH=1 and a development user without cards, e.g.
//                                                `--api-only http://127.0.0.1:5173` checks the Vite proxy of `pnpm dev`
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAIN = join(ROOT, 'apps/server/dist/main.js');
const START_TIMEOUT_MS = 10_000;
const EXIT_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 5_000;

const CARD_LINES = 'der Hund, die Hunde --- собака\nкішка --- die Katze, die Katzen\nder Hund, die Hunde --- собака\nbad line';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function step(number, text) {
  console.log(`ok ${number}  ${text}`);
}

/** A port nobody listens on right now. */
function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

/**
 * Starts the built server with exactly these variables: nothing of the caller's environment (a BOT_TOKEN, a
 * PUBLIC_URL) leaks into it, and no `.env` file is read.
 */
function startServer(env) {
  const child = spawn(process.execPath, [MAIN], {
    cwd: ROOT,
    env: { PATH: process.env.PATH ?? '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const server = { child, stdout: '', stderr: '', exit: null };
  child.stdout.setEncoding('utf8').on('data', (chunk) => (server.stdout += chunk));
  child.stderr.setEncoding('utf8').on('data', (chunk) => (server.stderr += chunk));
  server.exited = new Promise((done) => {
    child.once('error', (error) => done({ code: null, signal: null, error }));
    // 'close' and not 'exit': the output has been read completely by then.
    child.once('close', (code, signal) => done({ code, signal }));
  });
  void server.exited.then((exit) => (server.exit = exit));
  return server;
}

function outputOf(server) {
  return `--- stdout ---\n${server.stdout}--- stderr ---\n${server.stderr}`;
}

/** The exit of the process, or a failure when it is still running after `ms`. */
async function waitForExit(server, ms) {
  let timer;
  const timeout = new Promise((done) => {
    timer = setTimeout(() => done(null), ms);
  });
  const exit = await Promise.race([server.exited, timeout]);
  clearTimeout(timer);
  check(exit !== null, `the server did not exit within ${ms / 1000} s`);
  check(exit.error === undefined, `the server could not be started: ${exit.error?.message}`);
  return exit;
}

async function request(base, method, path, { token, body } = {}) {
  const headers = {};
  if (token !== undefined) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    // A redirect is an answer to look at, not to follow.
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await response.text();
  const type = response.headers.get('content-type') ?? '';
  let json;
  if (type.includes('application/json')) {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }
  return { status: response.status, headers: response.headers, type, text, json };
}

/** Fails unless the response has that status and a JSON body; returns the body. */
function expectJson(response, status, what) {
  check(response.status === status, `${what}: expected ${status}, got ${response.status} ${response.text.slice(0, 300)}`);
  check(response.json !== undefined, `${what}: expected a JSON body, got ${response.type || 'no content type'}`);
  return response.json;
}

async function waitForHealth(base, server) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    check(server.exit === null, `the server exited during startup (code ${server.exit?.code})`);
    try {
      const response = await request(base, 'GET', '/api/health');
      if (response.status === 200) return;
    } catch {
      // not listening yet
    }
    check(Date.now() < deadline, `GET /api/health did not answer 200 within ${START_TIMEOUT_MS / 1000} s`);
    await sleep(100);
  }
}

/**
 * Step 2: the domain gives the product two paths. The web build is served under /web/ (unknown pages fall back to the
 * shell), the API under /api, and nothing else is a page.
 */
async function checkStatic(base) {
  const shell = await request(base, 'GET', '/web/');
  check(shell.status === 200, `GET /web/: expected 200, got ${shell.status}`);
  check(shell.type.includes('text/html'), `GET /web/: expected HTML, got ${shell.type}`);
  check(shell.text.includes('id="root"'), 'GET /web/: the HTML shell has no id="root" (was the web app built?)');
  check(Boolean(shell.headers.get('content-security-policy')), 'GET /web/: no Content-Security-Policy header');

  // Every file the shell names lives under /web/ too: Vite's `base` and the server's WEB_BASE_PATH agree.
  const files = [...shell.text.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((match) => match[1]).filter((url) => !/^https?:/.test(url));
  check(files.some((url) => url.endsWith('.js')), 'GET /web/: the HTML shell names no script');
  for (const url of files) {
    check(url.startsWith('/web/'), `the HTML shell names ${url}, which is outside /web/ (do Vite's base and WEB_BASE_PATH differ?)`);
    const file = await request(base, 'GET', url);
    check(file.status === 200, `GET ${url}: expected 200, got ${file.status}`);
    if (url.endsWith('.js')) check(file.type.includes('javascript'), `GET ${url}: expected JavaScript, got ${file.type}`);
  }

  // Node's fetch sends `Accept: */*`: the fallback must not depend on the header.
  const page = await request(base, 'GET', '/web/words');
  check(page.status === 200 && page.text === shell.text, `GET /web/words: expected the HTML shell, got ${page.status} ${page.type}`);

  for (const entry of ['/', '/web']) {
    const redirect = await request(base, 'GET', entry);
    const location = redirect.headers.get('location');
    check(redirect.status === 302 && location === '/web/', `GET ${entry}: expected 302 to /web/, got ${redirect.status} ${location ?? ''}`);
  }

  const outside = expectJson(await request(base, 'GET', '/words'), 404, 'GET /words');
  check(outside.error?.code === 'not_found', `GET /words: expected the error code not_found, got ${JSON.stringify(outside)}`);
  const missing = expectJson(await request(base, 'GET', '/api/nope'), 404, 'GET /api/nope');
  check(missing.error?.code === 'not_found', `GET /api/nope: expected the error code not_found, got ${JSON.stringify(missing)}`);
  step(2, 'the HTML shell (with its Content-Security-Policy) and its files under /web/, / and /web lead there, 404 JSON on /words and /api/nope');
}

/** Steps 3-6: development login, cards, one training answer with its replay, statistics, undo. */
async function exerciseApi(base) {
  // 3. The route validates an object body, so `{}` must be sent.
  const login = expectJson(await request(base, 'POST', '/api/auth/dev', { body: {} }), 200, 'POST /api/auth/dev');
  const token = login.token;
  check(typeof token === 'string' && token.length >= 20, 'POST /api/auth/dev: no session token in the response');
  const me = expectJson(await request(base, 'GET', '/api/me', { token }), 200, 'GET /api/me');
  check(me.user?.id === login.user?.id, 'GET /api/me: another user than the one that logged in');
  step(3, `development login as user ${me.user.id}, GET /api/me`);

  // 4.
  const added = expectJson(await request(base, 'POST', '/api/cards', { token, body: { text: CARD_LINES } }), 200, 'POST /api/cards');
  check(
    added.added?.length === 2 && added.duplicates?.length === 1 && added.errors?.length === 1,
    `POST /api/cards: expected 2 added, 1 duplicate, 1 error; got ${added.added?.length}, ${added.duplicates?.length}, ${added.errors?.length}`,
  );
  check(Number.isInteger(added.batchId), 'POST /api/cards: no batch id');
  const list = expectJson(await request(base, 'GET', '/api/cards', { token }), 200, 'GET /api/cards');
  check(list.total === 2, `GET /api/cards: expected total 2, got ${list.total} (the development user must start without cards)`);
  const found = expectJson(await request(base, 'GET', '/api/cards?query=katze', { token }), 200, 'GET /api/cards?query=katze');
  check(
    found.items?.length === 1 && found.items[0].foreign === 'die Katze, die Katzen',
    `GET /api/cards?query=katze: expected the one card "die Katze, die Katzen", got ${JSON.stringify(found.items?.map((card) => card.foreign))}`,
  );
  step(4, 'bulk add: 2 added, 1 duplicate, 1 error; the list has 2 cards; the search finds "die Katze"');

  // 5.
  const started = expectJson(await request(base, 'POST', '/api/training/start', { token }), 200, 'POST /api/training/start');
  check(started.status === 'asking', `POST /api/training/start: expected status asking, got ${started.status}`);
  const question = started.question;
  const card = list.items.find((item) => item.id === question.cardId);
  check(card !== undefined, `POST /api/training/start: the asked card ${question.cardId} is not in the list`);
  const answer = { questionId: question.id, answer: question.direction === 'foreign_to_native' ? card.native : card.foreign };
  const first = expectJson(await request(base, 'POST', '/api/training/answer', { token, body: answer }), 200, 'POST /api/training/answer');
  check(first.outcome?.verdict === 'correct', `POST /api/training/answer: expected the verdict correct, got ${first.outcome?.verdict}`);
  check(first.replayed === false, 'POST /api/training/answer: the first submission must not be a replay');
  const again = expectJson(await request(base, 'POST', '/api/training/answer', { token, body: answer }), 200, 'POST /api/training/answer (again)');
  check(again.replayed === true, 'POST /api/training/answer: the repeated submission must be answered as a replay');
  check(again.outcome?.verdict === 'correct', 'POST /api/training/answer: the replay must return the recorded verdict');
  const stats = expectJson(await request(base, 'GET', '/api/stats', { token }), 200, 'GET /api/stats');
  check(stats.today?.answers === 1, `GET /api/stats: expected today.answers 1, got ${stats.today?.answers}`);
  step(5, 'training: a correct answer, its replay, and exactly one answer in the statistics');

  // 6.
  const undone = expectJson(await request(base, 'POST', '/api/cards/undo', { token, body: { batchId: added.batchId } }), 200, 'POST /api/cards/undo');
  check(undone.removed === 2, `POST /api/cards/undo: expected removed 2, got ${undone.removed}`);
  step(6, 'undo removed the 2 added cards');
}

/** Step 8: a configuration that must refuse to start. */
async function expectRefusal(env, fragment) {
  const server = startServer({ PORT: String(await freePort()), LOG_LEVEL: 'warn', ...env });
  try {
    const exit = await waitForExit(server, START_TIMEOUT_MS);
    check(exit.code !== 0 && exit.code !== null, `expected a non-zero exit code, got ${exit.code} (signal ${exit.signal})`);
    check(server.stderr.includes(fragment), `stderr does not contain "${fragment}":\n${server.stderr}`);
  } finally {
    if (server.exit === null) server.child.kill('SIGKILL');
  }
}

async function runAll() {
  check(existsSync(MAIN), `${MAIN} does not exist: run \`pnpm build\` first`);
  const dataDir = mkdtempSync(join(tmpdir(), 'words-smoke-'));
  let server = null;
  try {
    // 1.
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    server = startServer({
      NODE_ENV: 'development',
      DEV_AUTH: '1',
      PORT: String(port),
      DATABASE_PATH: join(dataDir, 'words.db'),
      LOG_LEVEL: 'warn',
    });
    await waitForHealth(base, server);
    step(1, `the built server answers GET /api/health on port ${port} (no BOT_TOKEN)`);

    await checkStatic(base);
    await exerciseApi(base);

    // 7.
    server.child.kill('SIGTERM');
    const exit = await waitForExit(server, EXIT_TIMEOUT_MS);
    check(exit.code === 0, `after SIGTERM: expected exit code 0, got ${exit.code} (signal ${exit.signal})`);
    step(7, 'SIGTERM: clean exit with code 0');

    // 8.
    const database = { DATABASE_PATH: join(dataDir, 'refused.db') };
    await expectRefusal({ NODE_ENV: 'production', DEV_AUTH: '1', ...database }, 'DEV_AUTH must not be enabled');
    await expectRefusal(
      { NODE_ENV: 'development', DEV_AUTH: '1', PUBLIC_URL: 'https://x.example.com', ...database },
      'DEV_AUTH must not be combined',
    );
    step(8, 'DEV_AUTH is refused in production and with a public https PUBLIC_URL');
  } catch (error) {
    if (server !== null) console.error(outputOf(server));
    throw error;
  } finally {
    if (server !== null && server.exit === null) server.child.kill('SIGKILL');
    rmSync(dataDir, { recursive: true, force: true });
  }
}

const args = process.argv.slice(2);
try {
  if (args.length === 0) {
    await runAll();
  } else if (args.length === 2 && args[0] === '--api-only' && /^https?:\/\/[^/]+$/.test(args[1])) {
    await exerciseApi(args[1]);
  } else {
    throw new Error('usage: node scripts/smoke.mjs [--api-only http://host:port]');
  }
  console.log('smoke test passed');
} catch (error) {
  console.error(`smoke test FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
