import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ path: string[] }> };
const allowed = new Set([
  'auth',
  'schools',
  'school',
  'students',
  'parents',
  'invoices',
  'payments',
  'gateway',
  'reports',
  'audit',
  'health',
]);

async function proxy(
  request: NextRequest,
  context: Context,
): Promise<Response> {
  const { path } = await context.params;
  if (
    !path.length ||
    !allowed.has(path[0]!) ||
    path.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
  ) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Resource not found' } },
      { status: 404 },
    );
  }
  const headers = new Headers();
  for (const name of [
    'authorization',
    'cookie',
    'content-type',
    'origin',
    'x-school-id',
    'x-csrf-token',
    'idempotency-key',
  ]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const base = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';
    const url = new URL(
      `/api/${path.join('/')}${request.nextUrl.search}`,
      base,
    );
    const upstream = await fetch(url, {
      method: request.method,
      headers,
      cache: 'no-store',
      redirect: 'manual',
      ...(!['GET', 'HEAD'].includes(request.method)
        ? { body: await request.arrayBuffer() }
        : {}),
      signal: AbortSignal.timeout(15000),
    });
    const responseHeaders = new Headers();
    responseHeaders.set('Cache-Control', 'no-store');
    const disposition = upstream.headers.get('content-disposition');
    if (disposition) responseHeaders.set('content-disposition', disposition);
    const contentType = upstream.headers.get('content-type');
    if (contentType) responseHeaders.set('content-type', contentType);
    for (const cookie of upstream.headers.getSetCookie())
      responseHeaders.append('set-cookie', cookie);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      {
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'The API is currently unavailable',
        },
      },
      { status: 503 },
    );
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
