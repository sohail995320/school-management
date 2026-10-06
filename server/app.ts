import Fastify, { type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
const staticFiles = process.env.VERCEL ? null : (await import('@fastify/static')).default;
import rateLimit from '@fastify/rate-limit';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import type { DB } from './db.js';
import type { User } from '../shared/types.js';
import {
  AppError,
  assert,
  audit,
  currentUser,
  digest,
  token,
  checkPassword,
  hashPassword,
  safeUser,
} from './security.js';
import { password, email } from './validation.js';
import { registerPeople } from './people.js';
import { registerAcademics } from './academics.js';
import { registerLearning } from './learning.js';
import { registerFinance } from './finance.js';
import { registerViews } from './views.js';
declare module 'fastify' {
  interface FastifyRequest {
    user: User;
    csrf: string;
  }
}
export interface Context {
  db: DB;
  write<T>(req: FastifyRequest, fn: (tx: DB, user: User) => Promise<T>): Promise<T>;
}
export async function buildApp(db: DB, options: { testing?: boolean } = {}) {
  const origin = process.env.APP_ORIGIN || 'http://localhost:5173';
  const production = process.env.NODE_ENV === 'production';
  const origins = new Set([origin]);
  if (!production) {
    const local = new URL(origin);
    if (['localhost', '127.0.0.1'].includes(local.hostname)) {
      local.hostname = local.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
      origins.add(local.origin);
    }
  }
  if (production)
    assert(/^https:\/\/[^/]+$/.test(origin), 'Production APP_ORIGIN must be an HTTPS origin.');
  const app = Fastify({
    logger: options.testing
      ? false
      : { redact: ['req.headers.cookie', 'req.headers.authorization', 'req.body.password'] },
    bodyLimit: 512 * 1024,
    trustProxy:
      process.env.TRUST_PROXY === '1' ? (_address: string, hop: number) => hop < 1 : false,
  });
  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: production
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:'],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            frameAncestors: ["'none'"],
            formAction: ["'self'"],
          },
        }
      : false,
  });
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    allowList: () => !!options.testing,
  });
  app.setErrorHandler((err, req, reply) => {
    const e = err as Error & { code?: string; statusCode?: number };
    if (err instanceof z.ZodError)
      return reply.code(400).send({
        error: err.issues
          .map((i) => `${i.path.join('.') ? i.path.join('.') + ': ' : ''}${i.message}`)
          .slice(0, 4)
          .join(' '),
      });
    if (e instanceof AppError) return reply.code(e.statusCode).send({ error: e.message });
    if (e.code === '23505')
      return reply.code(409).send({
        error: 'This record already exists. Check the unique number or the selected combination.',
      });
    if (e.code === 'P0001')
      return reply.code(400).send({
        error:
          'This change would violate a protected record, locked examination or financial balance.',
      });
    if (
      e.code === '23503' ||
      e.code === '23514' ||
      e.code === '22P02' ||
      e.code === '22007' ||
      e.code === '22008'
    )
      return reply.code(400).send({
        error: 'Some values or linked records are invalid. Check your selection and try again.',
      });
    if (e.statusCode && e.statusCode < 500)
      return reply.code(e.statusCode).send({
        error:
          e.statusCode === 429
            ? 'Too many requests. Please wait before trying again.'
            : 'The request could not be processed.',
      });
    req.log.error({ err }, 'Request failed');
    return reply
      .code(500)
      .send({ error: 'Unable to complete this action. Please try again or contact the school.' });
  });
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return;
    reply.header('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      assert(
        origins.has(req.headers.origin ?? ''),
        'This request came from an untrusted origin.',
        403,
      );
      assert(
        req.headers['content-type']?.startsWith('application/json'),
        'Please send a JSON request.',
        415,
      );
    }
    if (['/api/auth/login', '/api/health'].includes(req.url.split('?')[0])) return;
    const u = req.cookies.school_session
      ? await currentUser(db, digest(req.cookies.school_session))
      : null;
    assert(u, 'Please sign in to continue.', 401);
    req.user = safeUser(u) as User;
    req.csrf = u.csrf_token;
    if (!['GET', 'HEAD'].includes(req.method))
      assert(
        req.headers['x-csrf-token'] === u.csrf_token,
        'Your session has changed. Refresh and try again.',
        403,
      );
    if (
      u.must_change_password &&
      !['/api/auth/me', '/api/auth/password', '/api/auth/logout'].includes(req.url.split('?')[0])
    )
      throw new AppError(403, 'Please change your temporary password before continuing.');
  });
  const ctx: Context = {
    db,
    write: async (req, fn) =>
      db.transaction(async (tx) => {
        await tx.query('SELECT id FROM school_settings WHERE id=1 FOR UPDATE');
        const u = await currentUser(tx, digest(req.cookies.school_session ?? ''));
        assert(u, 'Please sign in again.', 401);
        assert(
          !u.must_change_password || req.url.startsWith('/api/auth/'),
          'Change your temporary password first.',
          403,
        );
        return fn(tx, safeUser(u) as User);
      }),
  };
  app.get('/api/health', async () => {
    await db.query('SELECT 1');
    return { ok: true };
  });
  const dummyHash = await hashPassword(token());
  app.post(
    '/api/auth/login',
    { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const body = z.object({ email, password: z.string().min(1).max(128) }).parse(req.body);
      const key = digest(body.email);
      const [attempt] = await db.query(
        'SELECT attempts FROM login_attempts WHERE key=$1 AND reset_at>now()',
        [key],
      );
      assert(
        !attempt || Number(attempt.attempts) < 10,
        'Too many unsuccessful attempts. Please try again in 15 minutes.',
        429,
      );
      const [u] = await db.query('SELECT * FROM users WHERE email=$1', [body.email]);
      const valid = await checkPassword(body.password, u?.password_hash ?? dummyHash);
      if (!u || !valid || !u.active) {
        await db.query(
          "INSERT INTO login_attempts(key,attempts,reset_at) VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN login_attempts.reset_at<now() THEN 1 ELSE login_attempts.attempts+1 END, reset_at=CASE WHEN login_attempts.reset_at<now() THEN now()+interval '15 minutes' ELSE login_attempts.reset_at END",
          [key],
        );
        throw new AppError(401, 'Email or password is incorrect, or this account is inactive.');
      }
      const session = token(),
        csrf = token();
      await db.transaction(async (tx) => {
        await tx.query('DELETE FROM login_attempts WHERE key=$1', [key]);
        await tx.query('DELETE FROM sessions WHERE expires_at<now()');
        await tx.query(
          "INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at) VALUES($1,$2,$3,now()+interval '8 hours')",
          [digest(session), u.id, csrf],
        );
      });
      reply.setCookie('school_session', session, {
        httpOnly: true,
        secure: production,
        sameSite: 'lax',
        path: '/',
        maxAge: 28800,
      });
      const profile = await currentUser(db, digest(session));
      assert(profile, 'This account is no longer active.', 401);
      return { user: safeUser(profile), csrf };
    },
  );
  app.get('/api/auth/me', async (req) => ({ user: req.user, csrf: req.csrf }));
  app.post('/api/auth/logout', async (req, reply) => {
    await db.query('DELETE FROM sessions WHERE token_hash=$1', [
      digest(req.cookies.school_session!),
    ]);
    reply.clearCookie('school_session', { path: '/' });
    return { ok: true };
  });
  app.post('/api/auth/password', async (req) => {
    const b = z.object({ current: z.string().max(128), password }).parse(req.body);
    return ctx.write(req, async (tx, u) => {
      const [raw] = await tx.query('SELECT password_hash FROM users WHERE id=$1', [u.id]);
      assert(await checkPassword(b.current, raw.password_hash), 'Current password is incorrect.');
      assert(b.current !== b.password, 'Choose a different password.');
      await tx.query('UPDATE users SET password_hash=$1,must_change_password=false WHERE id=$2', [
        await hashPassword(b.password),
        u.id,
      ]);
      await tx.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [
        u.id,
        digest(req.cookies.school_session!),
      ]);
      await audit(tx, u, 'password_changed', 'users', u.id);
      return { ok: true };
    });
  });
  registerPeople(app, ctx);
  registerAcademics(app, ctx);
  registerLearning(app, ctx);
  registerFinance(app, ctx);
  registerViews(app, ctx);
  if (staticFiles && existsSync(resolve('dist/index.html'))) {
    await app.register(staticFiles, {
      root: resolve('dist'),
      prefix: '/',
      maxAge: production ? '1h' : 0,
    });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api/')
        ? reply.code(404).send({ error: 'This page does not exist.' })
        : reply.header('Cache-Control', 'no-cache').sendFile('index.html'),
    );
  }
  return app;
}

