import fs from 'fs/promises';
import path from 'path';

const locks = new Map();

async function withLock(key, fn){
  const prev = locks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise(r=>{ release = r; });
  locks.set(key, prev.then(() => gate));
  try{
    await prev;
    return await fn();
  } finally {
    release();
    // Best-effort cleanup when queue drains
    try{
      const cur = locks.get(key);
      if(cur === gate) locks.delete(key);
    }catch(e){}
  }
}

export function dataPath(...parts){
  return path.join(process.cwd(), 'data', ...parts);
}

export async function readJson(file, fallback){
  const full = dataPath(file);
  try{
    const raw = await fs.readFile(full, 'utf8');
    return JSON.parse(raw);
  } catch(e){
    return fallback;
  }
}

export async function writeJson(file, value){
  const full = dataPath(file);
  await fs.mkdir(path.dirname(full), { recursive: true });
  const tmp = full + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, full);
}

export async function updateJson(file, fallback, updater){
  return withLock(file, async () => {
    const cur = await readJson(file, fallback);
    const next = await updater(cur);
    await writeJson(file, next);
    return next;
  });
}
