import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const PORT = Number(process.env.PORT || 3001);
const DATA_DIR = process.env.DATA_DIR || '/data';
const ROASTS_FILE = path.join(DATA_DIR, 'roasts.json');
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(ROASTS_FILE);
  } catch {
    await fs.writeFile(ROASTS_FILE, '[]', 'utf8');
  }
}

async function readRoasts() {
  await ensureDataFile();
  const raw = await fs.readFile(ROASTS_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function writeRoasts(roasts) {
  await ensureDataFile();
  const tmpFile = `${ROASTS_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(roasts, null, 2), 'utf8');
  await fs.rename(tmpFile, ROASTS_FILE);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/roasts') {
      const roasts = await readRoasts();
      return sendJson(res, 200, roasts);
    }

    if (req.method === 'POST' && url.pathname === '/api/roasts') {
      const raw = await readBody(req);
      const record = JSON.parse(raw);
      if (!record || typeof record.id !== 'string' || !Array.isArray(record.telemetry)) {
        return sendJson(res, 400, { error: 'Invalid roast record' });
      }
      const roasts = await readRoasts();
      const filtered = roasts.filter((r) => r.id !== record.id);
      const next = [record, ...filtered];
      await writeRoasts(next);
      return sendJson(res, 201, record);
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/api/roasts/')) {
      const id = decodeURIComponent(url.pathname.slice('/api/roasts/'.length));
      if (!id) return sendJson(res, 400, { error: 'Missing roast id' });
      const roasts = await readRoasts();
      const next = roasts.filter((r) => r.id !== id);
      await writeRoasts(next);
      return sendJson(res, 200, { deleted: id });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return sendJson(res, 500, { error: message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`RoastLog API listening on :${PORT}, storing data in ${DATA_DIR}`);
});
