import fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerRoutes } from './routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function start() {
  const app = fastify({ logger: true });

  const publicDirCandidates = [
    path.resolve(__dirname, '../../web/public'),
    path.resolve(process.cwd(), 'web/public'),
    path.resolve(__dirname, 'public'),
  ];

  const publicDir = publicDirCandidates.find((p) => fs.existsSync(p));
  if (!publicDir) {
    throw new Error(`Static public dir not found. Tried: ${publicDirCandidates.join(', ')}`);
  }

  app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/static/',
  });

  app.get('/', (_req: FastifyRequest, reply: FastifyReply) => {
    reply.sendFile('index.html');
  });

  await registerRoutes(app);

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';

  try {
    await app.listen({ port, host });
    app.log.info(`Web UI available at http://${host}:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
