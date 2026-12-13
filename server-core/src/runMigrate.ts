import { runMigrations } from './migrate';
import { closePool } from './db';

runMigrations()
  .then(async (applied) => {
    if (applied.length === 0) {
      console.log('No pending migrations. Schema is up to date.');
    } else {
      console.log('Applied migrations:', applied.join(', '));
    }
    await closePool();
  })
  .catch(async (err) => {
    console.error('Migration failed:', err);
    await closePool();
    process.exit(1);
  });
