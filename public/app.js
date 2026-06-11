const state = {
  platforms: [],
  todos: [],
  ideas: [],
  posts: [],
  metrics: [],
  ugcDeals: []
};

const selectors = {
  openTodos: document.querySelector('#openTodos'),
  scheduledPosts: document.querySelector('#scheduledPosts'),
  readyIdeas: document.querySelector('#readyIdeas'),
  activeDeals: document.querySelector('#activeDeals'),
  todoCount: document.querySelector('#todoCount'),
  todoList: document.querySelector('#todoList'),
  timeline: document.querySelector('#timeline'),
  ideaList: document.querySelector('#ideaList'),
  platformNeeds: document.querySelector('#platformNeeds'),
  metricsList: document.querySelector('#metricsList'),
  metricPlatform: document.querySelector('#metricPlatform'),
  ugcList: document.querySelector('#ugcList')
};

document.querySelector('#refreshButton').addEventListener('click', loadDashboard);
document.querySelector('#todoForm').addEventListener('submit', (event) => {
  submitForm(event, 'todos', (data) => ({ ...data, status: 'Open' }));
});
document.querySelector('#ideaForm').addEventListener('submit', (event) => {
  submitForm(event, 'ideas', (data) => ({ ...data, status: 'Idea', platforms: ['TikTok', 'Instagram'] }));
});
document.querySelector('#postForm').addEventListener('submit', (event) => {
  submitForm(event, 'posts', (data) => ({
    ...data,
    platforms: Object.fromEntries(state.platforms.map((platform) => [platform, false]))
  }));
});
document.querySelector('#metricForm').addEventListener('submit', (event) => {
  submitForm(event, 'metrics', (data) => ({
    ...data,
    followers: Number(data.followers),
    views: Number(data.views),
    likes: Number(data.likes)
  }));
});
document.querySelector('#ugcForm').addEventListener('submit', (event) => submitForm(event, 'ugc', (data) => data));

document.body.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, collection, id } = button.dataset;
  if (action === 'delete') {
    await api(`/${collection}/${id}`, { method: 'DELETE' });
  }
  if (action === 'done') {
    await api(`/${collection}/${id}`, { method: 'PATCH', body: { status: 'Done' } });
  }
  if (action === 'ready') {
    await api(`/${collection}/${id}`, { method: 'PATCH', body: { status: 'Ready' } });
  }
  if (action === 'next-deal') {
    const deal = state.ugcDeals.find((item) => item.id === id);
    await api(`/${collection}/${id}`, { method: 'PATCH', body: { status: nextDealStatus(deal?.status) } });
  }
  await loadDashboard();
});

document.body.addEventListener('change', async (event) => {
  const checkbox = event.target.closest('input[data-platform]');
  if (!checkbox) return;

  const post = state.posts.find((item) => item.id === checkbox.dataset.postId);
  if (!post) return;

  await api(`/posts/${post.id}`, {
    method: 'PATCH',
    body: {
      platforms: {
        ...post.platforms,
        [checkbox.dataset.platform]: checkbox.checked
      }
    }
  });
  await loadDashboard();
});

loadDashboard();

async function loadDashboard() {
  const data = await fetchJson('/api/dashboard');
  Object.assign(state, data);
  renderPlatformOptions();
  renderSummary();
  renderTodos();
  renderIdeas();
  renderTimeline();
  renderPlatformNeeds();
  renderMetrics();
  renderUgcDeals();
}

function renderPlatformOptions() {
  selectors.metricPlatform.innerHTML = state.platforms
    .map((platform) => `<option>${escapeHtml(platform)}</option>`)
    .join('');
}

function renderSummary() {
  selectors.openTodos.textContent = state.todos.filter((todo) => todo.status !== 'Done').length;
  selectors.scheduledPosts.textContent = state.posts.length;
  selectors.readyIdeas.textContent = state.ideas.filter((idea) => idea.status === 'Ready').length;
  selectors.activeDeals.textContent = state.ugcDeals.filter((deal) => deal.status !== 'Paid').length;
}

function renderTodos() {
  const open = state.todos.filter((todo) => todo.status !== 'Done');
  selectors.todoCount.textContent = `${open.length} open`;
  selectors.todoList.innerHTML = open.length
    ? open
        .sort(byDate('dueDate'))
        .map(
          (todo) => `
            <section class="item">
              <div class="item-row">
                <span class="title">${escapeHtml(todo.title)}</span>
                <span class="chip warn">${escapeHtml(todo.priority || 'Medium')}</span>
              </div>
              <p class="meta">${formatDate(todo.dueDate)} ${todo.category ? `- ${escapeHtml(todo.category)}` : ''}</p>
              <div class="actions">
                <button class="secondary" data-action="done" data-collection="todos" data-id="${todo.id}" type="button">Done</button>
                <button class="danger" data-action="delete" data-collection="todos" data-id="${todo.id}" type="button">Delete</button>
              </div>
            </section>
          `
        )
        .join('')
    : emptyHtml();
}

function renderIdeas() {
  selectors.ideaList.innerHTML = state.ideas.length
    ? state.ideas
        .map(
          (idea) => `
            <section class="item">
              <div class="item-row">
                <span class="title">${escapeHtml(idea.title)}</span>
                <span class="chip">${escapeHtml(idea.status || 'Idea')}</span>
              </div>
              <p class="meta">${escapeHtml(idea.category || 'Content')} ${idea.hook ? `- ${escapeHtml(idea.hook)}` : ''}</p>
              <div class="chips">${(idea.platforms || []).map((platform) => `<span class="chip">${escapeHtml(platform)}</span>`).join('')}</div>
              <div class="actions">
                <button class="secondary" data-action="ready" data-collection="ideas" data-id="${idea.id}" type="button">Ready</button>
                <button class="danger" data-action="delete" data-collection="ideas" data-id="${idea.id}" type="button">Delete</button>
              </div>
            </section>
          `
        )
        .join('')
    : emptyHtml();
}

function renderTimeline() {
  selectors.timeline.innerHTML = state.posts.length
    ? state.posts
        .slice()
        .sort(byDate('scheduledDate'))
        .map(
          (post) => `
            <section class="item">
              <div class="item-row">
                <span class="title">${escapeHtml(post.title)}</span>
                <span class="chip">${formatDate(post.scheduledDate)}</span>
              </div>
              <div class="chips">
                <span class="chip">${escapeHtml(post.contentType || 'Content')}</span>
                <span class="chip ${post.status === 'Posted' ? 'done' : ''}">${escapeHtml(post.status || 'Idea')}</span>
              </div>
              ${platformCheckboxes(post)}
              <div class="actions">
                <button class="danger" data-action="delete" data-collection="posts" data-id="${post.id}" type="button">Delete</button>
              </div>
            </section>
          `
        )
        .join('')
    : emptyHtml();
}

function renderPlatformNeeds() {
  const needs = state.posts
    .map((post) => ({
      ...post,
      missing: state.platforms.filter((platform) => !post.platforms?.[platform])
    }))
    .filter((post) => post.missing.length > 0);

  selectors.platformNeeds.innerHTML = needs.length
    ? needs
        .map(
          (post) => `
            <section class="item">
              <span class="title">${escapeHtml(post.title)}</span>
              <p class="meta">${formatDate(post.scheduledDate)}</p>
              <div class="chips">${post.missing.map((platform) => `<span class="chip warn">${escapeHtml(platform)}</span>`).join('')}</div>
            </section>
          `
        )
        .join('')
    : '<p class="empty">Every planned post is checked off.</p>';
}

function renderMetrics() {
  const latestByPlatform = state.platforms.map((platform) => {
    const entries = state.metrics.filter((metric) => metric.platform === platform).sort(byDate('date'));
    return entries.at(-1) || { platform, followers: 0, views: 0, likes: 0, date: '' };
  });
  const maxViews = Math.max(1, ...latestByPlatform.map((metric) => Number(metric.views) || 0));

  selectors.metricsList.innerHTML = latestByPlatform
    .map(
      (metric) => `
        <section class="metric-card">
          <p class="meta">${escapeHtml(metric.platform)} ${metric.date ? `- ${formatDate(metric.date)}` : ''}</p>
          <strong>${number(metric.followers)}</strong>
          <p class="meta">${number(metric.views)} views - ${number(metric.likes)} likes</p>
          <div class="bar"><span style="width: ${Math.round(((Number(metric.views) || 0) / maxViews) * 100)}%"></span></div>
        </section>
      `
    )
    .join('');
}

function renderUgcDeals() {
  selectors.ugcList.innerHTML = state.ugcDeals.length
    ? state.ugcDeals
        .slice()
        .sort(byDate('deadline'))
        .map(
          (deal) => `
            <section class="item">
              <div class="item-row">
                <span class="title">${escapeHtml(deal.brand)}</span>
                <span class="chip ${deal.status === 'Paid' ? 'done' : ''}">${escapeHtml(deal.status || 'Outreach')}</span>
              </div>
              <p class="meta">${escapeHtml(deal.deliverable || '')}</p>
              <p class="meta">${deal.deadline ? formatDate(deal.deadline) : 'No deadline'} ${deal.rate ? `- ${escapeHtml(deal.rate)}` : ''}</p>
              <div class="actions">
                <button class="secondary" data-action="next-deal" data-collection="ugc" data-id="${deal.id}" type="button">Next</button>
                <button class="danger" data-action="delete" data-collection="ugc" data-id="${deal.id}" type="button">Delete</button>
              </div>
            </section>
          `
        )
        .join('')
    : emptyHtml();
}

async function submitForm(event, collection, mapData) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  await api(`/${collection}`, { method: 'POST', body: mapData(data) });
  form.reset();
  await loadDashboard();
}

async function api(path, options) {
  return fetchJson(`/api${path}`, {
    method: options.method,
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || `Request failed with ${response.status}`);
  }
  return body;
}

function platformCheckboxes(post) {
  return `
    <div class="platform-row">
      ${state.platforms
        .map(
          (platform) => `
            <label>
              <input data-post-id="${post.id}" data-platform="${escapeHtml(platform)}" type="checkbox" ${post.platforms?.[platform] ? 'checked' : ''}>
              ${escapeHtml(platform)}
            </label>
          `
        )
        .join('')}
    </div>
  `;
}

function nextDealStatus(status) {
  const statuses = ['Outreach', 'Negotiating', 'Filming', 'Delivered', 'Paid'];
  const index = statuses.indexOf(status);
  return statuses[Math.min(index + 1, statuses.length - 1)] || 'Negotiating';
}

function byDate(field) {
  return (a, b) => String(a[field] || '').localeCompare(String(b[field] || ''));
}

function formatDate(value) {
  if (!value) return 'No date';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return escapeHtml(value);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function number(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function emptyHtml() {
  return document.querySelector('#emptyTemplate').innerHTML;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
  });
}
