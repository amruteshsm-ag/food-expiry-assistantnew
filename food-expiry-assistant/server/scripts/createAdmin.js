import { supabaseAdmin } from '../config/supabase.js';
import { bootstrapFirstAdmin } from '../services/authService.js';

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return '';
}

async function run() {
  if (!supabaseAdmin) {
    console.error('Supabase is not configured in server/.env.');
    process.exit(1);
  }

  const email = parseArg('--email') || process.env.ADMIN_EMAIL || '';
  const password = parseArg('--password') || process.env.ADMIN_PASSWORD || '';
  const fullName = parseArg('--name') || process.env.ADMIN_NAME || 'System Super Admin';

  if (!email || !password) {
    console.error(
      'Usage: npm run create:admin -- --email admin@retail.com --password YourStrongPassword --name "Admin Name"'
    );
    process.exit(1);
  }

  try {
    const result = await bootstrapFirstAdmin({ email, password, fullName });
    console.log('Super Admin created successfully:', {
      id: result.user.id,
      email: result.user.email,
      role: result.user.role,
    });
  } catch (err) {
    console.error('Failed to create Super Admin:', err.message);
    process.exit(1);
  }
}

run();
