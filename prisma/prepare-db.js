// Load environment variables from .env file
try {
  require('dotenv').config();
} catch (_) {
  // Ignore if dotenv is not installed in the context
}

const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, 'schema.prisma');
let schema = fs.readFileSync(schemaPath, 'utf8');

const dbUrl = process.env.DATABASE_URL || '';
console.log('[prepare-db] DATABASE_URL resolves to:', dbUrl ? `${dbUrl.split('@')[1] || dbUrl}` : '(empty)');
const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');

const targetProvider = isPostgres ? 'postgresql' : 'sqlite';

// Match the provider specifically inside the datasource db { ... } block
const datasourceRegex = /(datasource\s+db\s*\{[\s\S]*?provider\s*=\s*")([^"]+)("[\s\S]*?\})/i;
const match = schema.match(datasourceRegex);

if (match) {
  const currentProvider = match[2];
  if (currentProvider !== targetProvider) {
    console.log(`[prepare-db] Switching database provider from "${currentProvider}" to "${targetProvider}"...`);
    schema = schema.replace(datasourceRegex, `$1${targetProvider}$3`);
    fs.writeFileSync(schemaPath, schema, 'utf8');
    console.log(`[prepare-db] schema.prisma updated successfully.`);
  } else {
    console.log(`[prepare-db] Database provider is already set to "${targetProvider}". No changes needed.`);
  }
} else {
  console.error(`[prepare-db] Error: Could not find datasource db block in schema.prisma.`);
}
