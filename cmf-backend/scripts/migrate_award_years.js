const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');

async function migrate() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) {
    console.error('❌ .env file not found at:', envPath);
    process.exit(1);
  }

  const envText = fs.readFileSync(envPath, 'utf8');
  const env = {};
  envText.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let v = match[2] || '';
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      env[match[1]] = v;
    }
  });

  const connection = await mysql.createConnection({
    host: env.DATABASE_HOST || 'localhost',
    port: parseInt(env.DATABASE_PORT || '3306'),
    user: env.DATABASE_USERNAME || 'root',
    password: env.DATABASE_PASSWORD || '',
    database: env.DATABASE_NAME || 'strapi',
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
  });

  console.log(`Connected to MySQL database: ${env.DATABASE_NAME} on ${env.DATABASE_HOST || 'localhost'}`);

  const [countBefore] = await connection.execute(
    "SELECT count(*) as total FROM membership_records WHERE name NOT REGEXP '^[0-9]{4} -'"
  );
  console.log(`Records needing year prefix: ${countBefore[0].total}`);

  const [res] = await connection.execute(`
    UPDATE membership_records 
    SET name = CONCAT(
      COALESCE(YEAR(valid_from), YEAR(valid_until), YEAR(created_at), 2026), 
      ' - ', 
      REGEXP_REPLACE(name, '^[0-9]{4} - ', '')
    )
    WHERE name IS NOT NULL
  `);

  console.log(`✅ Successfully updated ${res.affectedRows} membership records with accurate year prefixes!`);
  
  await connection.end();
  process.exit(0);
}

migrate().catch(err => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
