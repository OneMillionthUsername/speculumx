import express from 'express';
import logger from '../utils/logger.js';
import { DatabaseService } from '../databases/mariaDB.js';
import { isAppReady } from '../app.js';
import { buildFeed, FEED_PATH } from '../services/feedService.js';

const FEED_POSTS = 20;

/**
 * `GET /feed.xml`: RSS feed with the newest published posts.
 */
const feedRouter = express.Router();

feedRouter.get(FEED_PATH, async (req, res) => {
  // An error status, never an empty feed: readers then keep what they have and try again later
  if (!isAppReady()) {
    return res.status(503).type('text/plain').send('Service temporarily unavailable');
  }
  try {
    const posts = await DatabaseService.getPublishedPostsPaginated(FEED_POSTS, 0);
    res.set({
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    });
    return res.send(buildFeed(posts));
  } catch (error) {
    logger.error(`Error generating the RSS feed: ${error.message}`);
    return res.status(500).type('text/plain').send('Error generating feed');
  }
});

export default feedRouter;
