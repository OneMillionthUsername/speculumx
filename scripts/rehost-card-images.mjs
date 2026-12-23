#!/usr/bin/env node
/* Stores the external images of existing cards on this server, so that readers' browsers no longer
   contact the image hosts. New and edited cards are handled when they are saved.

   Usage:
     node scripts/rehost-card-images.mjs --dry-run   download and check every image, write nothing
     node scripts/rehost-card-images.mjs             store the images and change img_link in the database

   Prints the old URL of every card, so a change can be undone in /cards/manage. Can be repeated: cards with a
   local image are skipped. Exit code 1: an image could not be loaded (its card stays as it is). */

import { DatabaseService, closeDatabase, initializeDatabase, isMockDatabase } from '../databases/mariaDB.js';
import { isExternalImage, rehostCardImage } from '../services/cardImageService.js';

const dryRun = process.argv.includes('--dry-run');

async function main() {
  await initializeDatabase();
  if (isMockDatabase()) {
    console.error('Database is in mock mode (DB_* variables missing or connection failed) - nothing to do.');
    return 1;
  }
  const cards = (await DatabaseService.getAllCardsAdmin()).filter(card => isExternalImage(card.img_link));
  let failed = 0;
  for (const card of cards) {
    console.log(`#${card.id} ${card.title}\n    old: ${card.img_link}`);
    try {
      const img_link = await rehostCardImage(card.img_link, { dryRun });
      if (!dryRun) await DatabaseService.updateCard(card.id, { ...card, published: Boolean(card.published), img_link });
      console.log(`    new: ${img_link}${dryRun ? ' (dry run)' : ''}`);
    } catch (error) {
      failed++;
      console.log(`    FAIL ${error.message}`);
    }
  }
  console.log(`\n${cards.length - failed} of ${cards.length} external image(s) ${dryRun ? 'can be' : ''} stored locally, ${failed} failed.`.replace('  ', ' '));
  return failed > 0 ? 1 : 0;
}

try {
  const code = await main();
  await closeDatabase();
  process.exit(code);
} catch (error) {
  console.error(`Re-hosting card images failed: ${error.message}`);
  await closeDatabase().catch(() => {});
  process.exit(1);
}
