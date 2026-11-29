import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { publishArticle } from '../../lib/article-mutations';

type RuntimeEnv = {
  ARTICLES_WRITE_TOKEN?: string;
};

const MAX_BODY_CHARS = 4_096;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const runtimeEnv = env as unknown as RuntimeEnv;
  const expectedToken = runtimeEnv.ARTICLES_WRITE_TOKEN;

  if (!expectedToken) {
    return jsonResponse({ error: 'Article write endpoint is not configured.' }, 503);
  }

  if (request.headers.get('authorization') !== `Bearer ${expectedToken}`) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_CHARS) {
    return jsonResponse({ error: 'Request body is too large.' }, 413);
  }

  let body: { id?: unknown };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ error: 'Request body must be a JSON object.' }, 400);
  }

  const articleId = typeof body.id === 'string' ? body.id.trim() : '';
  if (!articleId) return jsonResponse({ error: 'Missing article ID.' }, 400);

  const result = await publishArticle(articleId);
  if (!result.ok) return jsonResponse({ error: result.error, articleId }, result.status);

  return jsonResponse({
    success: true,
    message: 'Article published successfully.',
    article: result.article,
  });
};
