import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaNeon } from "@prisma/adapter-neon";
import fs from "fs";
import path from "path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

let prismaInstance: PrismaClient;

if (globalForPrisma.prisma) {
  prismaInstance = globalForPrisma.prisma;
} else {
  let dbUrl = process.env.DATABASE_URL || "file:./dev.db";
  const isPostgres = dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

  if (isPostgres) {
    const adapter = new PrismaNeon({ connectionString: dbUrl });
    prismaInstance = new PrismaClient({ adapter });
  } else {
    // On Vercel, the directory where the build runs is read-only at runtime.
    // We copy the pre-seeded SQLite database from the project bundle to /tmp/dev.db
    const isServerless = process.env.VERCEL === "1";
    if (isServerless) {
      const srcPath = path.join(process.cwd(), "dev.db");
      const destPath = "/tmp/dev.db";
      
      try {
        if (!fs.existsSync(destPath)) {
          console.log(`[db] Serverless environment detected. Copying pre-seeded dev.db to ${destPath}...`);
          fs.copyFileSync(srcPath, destPath);
          console.log(`[db] Pre-seeded dev.db copied to /tmp successfully.`);
        }
      } catch (err) {
        console.error(`[db] Failed to copy dev.db to /tmp:`, err);
      }
      
      dbUrl = "file:/tmp/dev.db";
    }

    const adapter = new PrismaBetterSqlite3({ url: dbUrl });
    prismaInstance = new PrismaClient({ adapter });
  }
  
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prismaInstance;
  }
}

export const db = prismaInstance;

// Automatically start background queue workers on database server-side bootstrap
const isTestEnv = typeof process !== "undefined" && (process.env.IS_TEST === "true" || process.env.NODE_ENV === "test");
if (typeof window === "undefined" && !isTestEnv) {
  import("./queue")
    .then((mod) => {
      mod.initializeQueueWorkers();
    })
    .catch((err) => {
      console.error("Failed to initialize queue workers:", err);
    });
}
