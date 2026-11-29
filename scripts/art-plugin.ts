import { basename, dirname, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import {
  ATLAS_IMAGE,
  ATLAS_JSON,
  buildArt,
  isArtSource,
  type ArtBuild,
  type ArtResult,
} from './art.ts';

const PLUGIN_NAME = 'jungle-cruise-art';

/**
 * Builds the sprite sheet and atlas from the sprite grids in `artDir`
 * (relative to the Vite root) per ADR 0003. The dev server serves both from
 * memory and reloads the page when an art file changes; `vite build` emits
 * them next to `index.html`. Nothing is written to the source tree.
 *
 * Bad art never ships: `vite build` fails with every error the art build
 * reports. In dev the errors are logged, shown in Vite's error overlay and
 * served as a 500 for the atlas until the art is fixed, which reloads the page.
 */
export function artPlugin(artDir = 'art'): Plugin {
  let dir = '';
  let command: 'build' | 'serve' = 'serve';

  return {
    name: PLUGIN_NAME,

    configResolved(config) {
      dir = resolve(config.root, artDir);
      command = config.command;
    },

    async buildStart() {
      if (command !== 'build') return;
      const art = await buildArt(dir);
      if (!art.ok) this.error(`art build failed:\n${art.errors.join('\n')}`);
      this.emitFile({ type: 'asset', fileName: ATLAS_IMAGE, source: art.png });
      this.emitFile({ type: 'asset', fileName: ATLAS_JSON, source: JSON.stringify(art.atlas) });
    },

    configureServer(server) {
      const { logger } = server.config;
      let latest: Promise<ArtResult> | undefined;

      /** Shows the errors in Vite's overlay on every open page, until a reload. */
      const showOverlay = (errors: string[]) =>
        server.ws.send({
          type: 'error',
          err: {
            message: `Art build failed:\n${errors.join('\n')}`,
            stack: '',
            plugin: PLUGIN_NAME,
          },
        });

      /**
       * Starts a fresh art build. Once it settles, if no newer build has
       * started: errors are logged and shown in the overlay, and a good build
       * after an art change reloads the page.
       */
      const rebuild = ({ reloadOnSuccess }: { reloadOnSuccess: boolean }) => {
        const build = buildArt(dir).catch((error: unknown): ArtResult => ({
          ok: false,
          errors: [error instanceof Error ? error.message : String(error)],
        }));
        latest = build;
        void build.then((art) => {
          if (build !== latest) return;
          if (art.ok) {
            if (reloadOnSuccess) server.ws.send({ type: 'full-reload' });
            return;
          }
          logger.error(`art: ${art.errors.length} error(s)\n${art.errors.join('\n')}`, {
            timestamp: true,
          });
          showOverlay(art.errors);
        });
        return build;
      };
      const isWatchedArt = (file: string) => dirname(file) === dir && isArtSource(basename(file));

      server.watcher.add(dir);
      server.watcher.on('all', (_event, file) => {
        if (!isWatchedArt(file)) return;
        logger.info(`art: ${relative(dir, file)} changed`, { timestamp: true });
        void rebuild({ reloadOnSuccess: true });
      });

      const routes = new Map<string, (art: ArtBuild) => [string, Uint8Array | string]>([
        [server.config.base + ATLAS_IMAGE, (art) => ['image/png', art.png]],
        [server.config.base + ATLAS_JSON, (art) => ['application/json', JSON.stringify(art.atlas)]],
      ]);

      server.middlewares.use((req, res, next) => {
        const route = routes.get((req.url ?? '').split('?')[0]!);
        if (!route) return next();
        void (latest ?? rebuild({ reloadOnSuccess: false })).then((art) => {
          res.setHeader('Cache-Control', 'no-store');
          if (!art.ok) {
            showOverlay(art.errors); // a page (re)loaded while the art is still broken
            res.statusCode = 500;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(art.errors.join('\n'));
            return;
          }
          const [type, body] = route(art);
          res.setHeader('Content-Type', type);
          res.end(body);
        });
      });
    },
  };
}
