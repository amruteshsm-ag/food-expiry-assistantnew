import { checkDatabaseConnection } from '../services/databaseService.js';

async function run() {
  console.log('Checking Supabase PostgreSQL connection...');
  const result = await checkDatabaseConnection();
  console.log(JSON.stringify(result, null, 2));

  if (result.configured && !result.connected) {
    process.exitCode = 1;
  }
}

run();
