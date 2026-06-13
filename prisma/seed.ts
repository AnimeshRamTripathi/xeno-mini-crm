import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { seedDatabase } from "../src/lib/seeder.ts";

async function main() {
  const adapter = new PrismaBetterSqlite3({ url: "file:./dev.db" });
  const prisma = new PrismaClient({ adapter });
  
  try {
    const result = await seedDatabase(prisma);
    console.log(`Seeding complete! Created ${result.customers} customers.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Error during seed execution:", e);
  process.exit(1);
});
