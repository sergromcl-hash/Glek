const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000-')) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

async function series(env, query) {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) throw new Error('Missing data API configuration');
  const rows = [];
  const url = new URL('/rest/v1/rpc/glek_market_series', env.SUPABASE_URL);
  url.searchParams.set('limit', '900');
  url.searchParams.set('order', 'asset_id.asc,observed_on.asc');
  for (;;) {
    url.searchParams.set('offset', String(rows.length));
    const upstream = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(query),
    signal: AbortSignal.timeout(8000),
  });
  if (!upstream.ok) throw new Error(`PostgreSQL API returned ${upstream.status}`);
    const page = await upstream.json();
    rows.push(...page);
    if (page.length < 900) break;
  }
  const assets = new Map();
  for (const row of rows) {
    let asset = assets.get(row.asset_id);
    if (!asset) {
      asset = {
        id: row.asset_id,
        name: row.asset_name,
        category: row.category_name,
        currency: row.currency,
        unit: row.unit,
        frequency: row.frequency,
        observationType: row.observation_type,
        observationNote: row.observation_note,
        source: { name: row.source_name, url: row.source_url },
        coverage: { from: row.available_from, to: row.available_to },
        points: [],
      };
      assets.set(row.asset_id, asset);
    }
    if (row.observed_on && row.price !== null && Number.isFinite(Number(row.price))) {
      asset.points.push({ date: row.observed_on, price: Number(row.price) });
    }
  }
  return [...assets.values()];
}

function summarize(points) {
  const first = points[0] ?? null;
  const last = points.at(-1) ?? null;
  const changePct = points.length > 1 && first.price !== 0
    ? Math.round((last.price / first.price - 1) * 10000) / 100
    : null;
  return { first, last, changePct, count: points.length };
}

async function api(url, env) {
  const match = url.pathname.match(/^\/api\/v1\/assets(?:\/([a-z0-9-]{1,60})(\/history)?)?\/?$/);
  if (!match) return json({ error: 'not_found' }, 404);
  const [, id, history] = match;
  const from = url.searchParams.get('from') || null;
  const to = url.searchParams.get('to') || null;
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
    return json({ error: 'invalid_period' }, 400);
  }
  try {
    const records = await series(env, { p_asset: id ?? null, p_from: from, p_to: to });
    const items = records.map(({ points, ...asset }) => ({
      ...asset, summary: summarize(points), ...(history ? { points } : {}),
    }));
    if (!id) return json({ items, requested: { from, to } });
    return items[0] ? json({ ...items[0], requested: { from, to } }) : json({ error: 'not_found' }, 404);
  } catch (error) {
    console.warn('Glek market API unavailable:', error.message);
    return json({ error: 'data_unavailable' }, 503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    if (url.pathname.startsWith('/api/')) {
      const response = await api(url, env);
      return request.method === 'HEAD' ? new Response(null, response) : response;
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const asset = Object.hasOwn(files, path) && files[path];
    if (!asset) return new Response('Not found', { status: 404, headers });
    return new Response(request.method === 'HEAD' ? null : asset.body, {
      headers: {
        ...headers,
        'Content-Type': `${asset.type}; charset=utf-8`,
        'Cache-Control': path === '/index.html' ? 'no-cache' : 'public, max-age=300',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'",
      },
    });
  },
};
