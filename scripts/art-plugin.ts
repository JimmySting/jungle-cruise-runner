import { basename, dirname, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { ATLAS_IMAGE, ATLAS_JSON, buildArt, isArtSource, type ArtBuild } from './art.ts';

/**
 * Builds the sprite sheet and atlas from the sprite grids in `artDir`
 * (relative to the Vite root) per ADR 0003. The dev server serves both from
 * memory and reloads the page when an art file changes; `vite build` emits
 * them next to `index.html`. Nothing is written to the source tree.
 */
export function artPlugin(artDir = 'art'): Plugin {
  let dir = '';
  let command: 'build' | 'serve' = 'serve';

  return {
    name: 'jungle-cruise-art',

    configResolved(config) {
      dir = resolve(config.root, artDir);
      command = config.command;
    },

    async buildStart() {
      if (command !== 'build') return;
      const { png, atlas } = await buildArt(dir);
      this.emitFile({ type: 'asset', fileName: ATLAS_IMAGE, source: png });
      this.emitFile({ type: 'asset', fileName: ATLAS_JSON, source: JSON.stringify(atlas) });
    },

    configureServer(server) {
      let pendingBuild: Promise<ArtBuild> | undefined;
      const latestArt = () => (pendingBuild ??= buildArt(dir));
      const isWatchedArt = (file: string) => dirname(file) === dir && isArtSource(basename(file));

      server.watcher.add(dir);
      server.watcher.on('all', (_event, file) => {
        if (!isWatchedArt(file)) return;
        pendingBuild = undefined;
        server.config.logger.info(`art: ${relative(dir, file)} changed, reloading`, {
          timestamp: true,
        });
        server.ws.send({ type: 'full-reload' });
      });

      const routes = new Map<string, (art: ArtBuild) => [string, Uint8Array | string]>([
        [server.config.base + ATLAS_IMAGE, (art) => ['image/png', art.png]],
        [server.config.base + ATLAS_JSON, (art) => ['application/json', JSON.stringify(art.atlas)]],
      ]);

      server.middlewares.use((req, res, next) => {
        const route = routes.get((req.url ?? '').split('?')[0]!);
        if (!route) return next();
        latestArt().then(
          (art) => {
            const [type, body] = route(art);
            res.setHeader('Content-Type', type);
            res.setHeader('Cache-Control', 'no-store');
            res.end(body);
          },
          (error: unknown) => {
            pendingBuild = undefined;
            const message = error instanceof Error ? error.message : String(error);
            server.config.logger.error(`art: ${message}`, { timestamp: true });
            res.statusCode = 500;
            res.end(message);
          },
        );
      });
    },
  };
}
