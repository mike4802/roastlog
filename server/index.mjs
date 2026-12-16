import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const PORT = Number(process.env.PORT || 3001);
const DATA_DIR = process.env.DATA_DIR || '/data';
const ROASTS_FILE = path.join(DATA_DIR, 'roasts.json');
const BEANS_FILE = path.join(DATA_DIR, 'beans.json');
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

async function ensureDataFile(filePath) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, '[]', 'utf8');
  }
}

async function readJsonArray(filePath) {
  await ensureDataFile(filePath);
  const raw = await fs.readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function writeJsonArray(filePath, items) {
  await ensureDataFile(filePath);
  const tmpFile = `${filePath}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(items, null, 2), 'utf8');
  await fs.rename(tmpFile, filePath);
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
      const roasts = await readJsonArray(ROASTS_FILE);
      return sendJson(res, 200, roasts);
    }

    if (req.method === 'POST' && url.pathname === '/api/roasts') {
      const raw = await readBody(req);
      const record = JSON.parse(raw);
      if (!record || typeof record.id !== 'string' || !Array.isArray(record.telemetry)) {
        console.warn(`[${new Date().toISOString()}] POST /api/roasts -> 400 Invalid roast record`);
        return sendJson(res, 400, { error: 'Invalid roast record' });
      }
      const roasts = await readJsonArray(ROASTS_FILE);
      const filtered = roasts.filter((r) => r.id !== record.id);
      const next = [record, ...filtered];
      await writeJsonArray(ROASTS_FILE, next);
      console.log(
        `[${new Date().toISOString()}] POST /api/roasts id=${record.id} bean=${record.beanId} pts=${record.telemetry.length} total=${next.length}`
      );
      return sendJson(res, 201, record);
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/api/roasts/')) {
      const id = decodeURIComponent(url.pathname.slice('/api/roasts/'.length));
      if (!id) return sendJson(res, 400, { error: 'Missing roast id' });
      const roasts = await readJsonArray(ROASTS_FILE);
      const next = roasts.filter((r) => r.id !== id);
      await writeJsonArray(ROASTS_FILE, next);
      console.log(`[${new Date().toISOString()}] DELETE /api/roasts id=${id} total=${next.length}`);
      return sendJson(res, 200, { deleted: id });
    }

    if (req.method === 'GET' && url.pathname === '/api/beans') {
      const beans = await readJsonArray(BEANS_FILE);
      return sendJson(res, 200, beans);
    }

    if (req.method === 'POST' && url.pathname === '/api/beans') {
      const raw = await readBody(req);
      const record = JSON.parse(raw);
      if (!record || typeof record.id !== 'string' || typeof record.name !== 'string') {
        console.warn(`[${new Date().toISOString()}] POST /api/beans -> 400 Invalid bean record`);
        return sendJson(res, 400, { error: 'Invalid bean record' });
      }
      const beans = await readJsonArray(BEANS_FILE);
      const filtered = beans.filter((b) => b.id !== record.id);
      const next = [record, ...filtered];
      await writeJsonArray(BEANS_FILE, next);
      console.log(`[${new Date().toISOString()}] POST /api/beans id=${record.id} name="${record.name}" total=${next.length}`);
      return sendJson(res, 201, record);
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/api/beans/')) {
      const id = decodeURIComponent(url.pathname.slice('/api/beans/'.length));
      if (!id) return sendJson(res, 400, { error: 'Missing bean id' });
      const beans = await readJsonArray(BEANS_FILE);
      const next = beans.filter((b) => b.id !== id);
      await writeJsonArray(BEANS_FILE, next);
      console.log(`[${new Date().toISOString()}] DELETE /api/beans id=${id} total=${next.length}`);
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
