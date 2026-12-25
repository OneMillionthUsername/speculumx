import express from 'express';

/**
 * Factory that returns a router with DB-dependent routes mounted.
 * Accepts the `requireDatabase` middleware so app.js keeps lifecycle control.
 */
/**
 * Create a router that mounts application routers behind a DB readiness
 * middleware. This factory keeps DB lifecycle concerns in one place so
 * `app.js` can control when the application starts accepting requests.
 */
export default function createDbRouter(requireDatabase, routes) {
  const dbRouter = express.Router();

  // Apply DB readiness check once for this router
  dbRouter.use(requireDatabase);

  // Mount the sub-routers (order preserved)
  dbRouter.use('/', routes.staticRouter);

  dbRouter.use('/api/blogpost', routes.postApiRouter);
  dbRouter.use('/api/comments', routes.commentsApiRouter);
  dbRouter.use('/api/cards', routes.cardApiRouter);
  dbRouter.use('/api/clippy', routes.clippyRouter);

  dbRouter.use('/auth', routes.authRouter);
  dbRouter.use('/blogpost', routes.postRouter);
  dbRouter.use('/upload', routes.uploadRouter);
  dbRouter.use('/comments', routes.commentsRouter);
  dbRouter.use('/cards', routes.cardRouter);

  return dbRouter;
}
