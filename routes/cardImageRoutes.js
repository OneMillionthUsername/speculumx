import express from 'express';
import { drawMotif } from '../public/assets/js/shared/cardMotifs.js';

/** Drawn card images: GET /card-image/<motif>/<seed> (public/assets/js/shared/cardMotifs.js) */
const cardImageRouter = express.Router();

cardImageRouter.get('/:motif/:seed', (req, res) => {
  const svg = drawMotif(req.params.motif, req.params.seed);
  if (!svg) return res.status(404).type('text/plain').send('Not found');
  // A day, not longer: the drawings may be improved under the same address
  res.set('Cache-Control', 'public, max-age=86400');
  return res.type('image/svg+xml').send(svg);
});

export default cardImageRouter;
