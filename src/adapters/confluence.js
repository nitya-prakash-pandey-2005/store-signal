import api, { route } from '@forge/api';
import { invalid } from '../domain/errors.js';

const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };
const NOT_CONNECTED = 'Store Signal cannot reach Confluence. Ask a site admin to connect the app to Confluence, then try again.';

async function request(client, path, options = {}) {
  let response;
  try {
    response = await client.requestConfluence(path, { headers: HEADERS, ...options });
  } catch (error) {
    // Forge asks the person for access itself. Anything else means there is no connection.
    if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
    console.error('Confluence call failed', error?.message);
    throw invalid(NOT_CONNECTED);
  }
  if (response.ok) return response.json();
  const body = await response.text().catch(() => '');
  console.error(`Confluence returned ${response.status}: ${body.slice(0, 300)}`);
  if ([401, 403, 404].includes(response.status)) throw invalid(NOT_CONNECTED);
  throw Object.assign(new Error(`Confluence returned ${response.status}`), { status: response.status });
}

const asApp = (path, options) => request(api.asApp(), path, options);
const link = (links, fallback) => (links?.webui && (links.base ?? fallback) ? `${links.base ?? fallback}${links.webui}` : null);

export function createConfluence() {
  async function listSpaces() {
    const { results } = await asApp(route`/wiki/api/v2/spaces?limit=100&status=current`);
    return results.filter((s) => s.type !== 'personal').map(({ id, key, name }) => ({ id: String(id), key, name }));
  }

  /** Page titles are unique in a space, so an existing page is used again and never overwritten. */
  async function savePage({ spaceId, parentId, title, html }) {
    const query = new URLSearchParams({ 'space-id': spaceId, title, status: 'current' });
    const found = await asApp(route`/wiki/api/v2/pages?${query}`);
    const old = found.results?.[0];
    if (old) return { id: String(old.id), url: link(old._links, found._links?.base), title };
    const page = await asApp(route`/wiki/api/v2/pages`, {
      method: 'POST',
      body: JSON.stringify({ spaceId, status: 'current', title, ...(parentId ? { parentId } : {}), body: { representation: 'storage', value: html } }),
    });
    return { id: String(page.id), url: link(page._links), title };
  }

  /** Searches as the person who asks, so nobody sees a page they may not open. */
  async function search(spaceKey, words, limit = 3) {
    const cql = `space = "${spaceKey.replace(/[^\w~-]/g, '')}" and type = page and siteSearch ~ "${words}"`;
    const query = new URLSearchParams({ cql, limit: String(limit) });
    const { results = [], _links } = await request(api.asUser(), route`/wiki/rest/api/search?${query}`);
    return results.filter((r) => r.content?.id).map((r) => ({ id: String(r.content.id), title: r.content.title, url: r.url && _links?.base ? `${_links.base}${r.url}` : null }));
  }

  async function readPage(id) {
    const page = await request(api.asUser(), route`/wiki/api/v2/pages/${id}?body-format=storage`);
    return { id: String(page.id), title: page.title, url: link(page._links), html: page.body?.storage?.value ?? '' };
  }

  return { listSpaces, savePage, search, readPage };
}
