import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_PLATFORMS = ['TikTok', 'Instagram', 'YouTube Shorts', 'X'];
const COLLECTIONS = new Set(['todos', 'ideas', 'posts', 'metrics', 'ugcDeals']);

export function createStore({ dataFile = path.join(process.cwd(), 'data', 'data.json') } = {}) {
  let writeQueue = Promise.resolve();

  async function read() {
    try {
      const raw = await readFile(dataFile, 'utf8');
      return normalizeData(JSON.parse(raw));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return createDefaultData();
      }
      if (error instanceof SyntaxError) {
        error.message = `Invalid JSON store at ${dataFile}: ${error.message}`;
      }
      throw error;
    }
  }

  async function write(nextData) {
    const data = normalizeData(nextData);
    await enqueue(() => writeAtomically(data));
    return data;
  }

  async function list(collection) {
    assertCollection(collection);
    const data = await read();
    return data[collection];
  }

  async function create(collection, input) {
    assertCollection(collection);
    return mutate((data) => {
      const now = new Date().toISOString();
      const item = {
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        ...sanitizeRecord(input)
      };
      data[collection].unshift(item);
      return item;
    });
  }

  async function update(collection, id, patch) {
    assertCollection(collection);
    return mutate((data) => {
      const index = data[collection].findIndex((item) => item.id === id);
      if (index === -1) {
        return null;
      }
      data[collection][index] = {
        ...data[collection][index],
        ...sanitizeRecord(patch),
        id,
        updatedAt: new Date().toISOString()
      };
      return data[collection][index];
    });
  }

  async function remove(collection, id) {
    assertCollection(collection);
    return mutate((data) => {
      const index = data[collection].findIndex((item) => item.id === id);
      if (index === -1) {
        return false;
      }
      const [deleted] = data[collection].splice(index, 1);
      return deleted;
    });
  }

  async function mutate(mutator) {
    return enqueue(async () => {
      const data = await read();
      const result = mutator(data);
      await writeAtomically(data);
      return result;
    });
  }

  function enqueue(task) {
    const run = writeQueue.catch(() => {}).then(task);
    writeQueue = run.catch(() => {});
    return run;
  }

  async function writeAtomically(data) {
    await mkdir(path.dirname(dataFile), { recursive: true });
    const tmpFile = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmpFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    try {
      await rename(tmpFile, dataFile);
    } catch (error) {
      if (error.code !== 'EPERM') {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
      await rename(tmpFile, dataFile);
    }
  }

  return { read, write, list, create, update, remove };
}

export function createDefaultData() {
  return {
    platforms: DEFAULT_PLATFORMS,
    todos: [
      {
        id: 'seed-todo-1',
        title: 'Batch film 3 short clips after class',
        dueDate: todayString(),
        priority: 'High',
        status: 'Open',
        category: 'Filming',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ],
    ideas: [
      {
        id: 'seed-idea-1',
        title: 'Gym bag essentials for students',
        category: 'Gym',
        hook: 'What is actually in our gym bags between classes',
        platforms: ['TikTok', 'Instagram'],
        status: 'Ready',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'seed-idea-2',
        title: 'Weekend travel edit',
        category: 'Travel',
        hook: 'Turn one cheap weekend into five pieces of content',
        platforms: ['Instagram', 'YouTube Shorts'],
        status: 'Idea',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ],
    posts: [
      {
        id: 'seed-post-1',
        title: 'Morning lift recap',
        scheduledDate: todayString(1),
        contentType: 'Gym',
        status: 'Editing',
        platforms: {
          TikTok: false,
          Instagram: false,
          'YouTube Shorts': false,
          X: false
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ],
    metrics: [
      {
        id: 'seed-metric-1',
        platform: 'TikTok',
        date: todayString(-7),
        followers: 120,
        views: 2400,
        likes: 310,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'seed-metric-2',
        platform: 'Instagram',
        date: todayString(-7),
        followers: 95,
        views: 1200,
        likes: 180,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ],
    ugcDeals: [
      {
        id: 'seed-ugc-1',
        brand: 'Campus meal-prep shop',
        deliverable: '1 Reel + 3 story frames',
        status: 'Outreach',
        deadline: todayString(5),
        rate: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ]
  };
}

function normalizeData(data) {
  const defaults = createDefaultData();
  return {
    platforms: Array.isArray(data?.platforms) ? data.platforms : defaults.platforms,
    todos: Array.isArray(data?.todos) ? data.todos : defaults.todos,
    ideas: Array.isArray(data?.ideas) ? data.ideas : defaults.ideas,
    posts: Array.isArray(data?.posts) ? data.posts : defaults.posts,
    metrics: Array.isArray(data?.metrics) ? data.metrics : defaults.metrics,
    ugcDeals: Array.isArray(data?.ugcDeals) ? data.ugcDeals : defaults.ugcDeals
  };
}

function assertCollection(collection) {
  if (!COLLECTIONS.has(collection)) {
    throw Object.assign(new Error(`Unknown collection: ${collection}`), { statusCode: 404 });
  }
}

function sanitizeRecord(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Expected a JSON object'), { statusCode: 400 });
  }
  const { id, createdAt, updatedAt, ...record } = input;
  return record;
}

function todayString(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
