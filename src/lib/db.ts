import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaNeon } from "@prisma/adapter-neon";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

let prismaInstance: PrismaClient;

if (globalForPrisma.prisma) {
  prismaInstance = globalForPrisma.prisma;
} else {
  const dbUrl = process.env.DATABASE_URL || "file:./dev.db";
  const isPostgres = dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

  if (isPostgres) {
    const adapter = new PrismaNeon({ connectionString: dbUrl });
    prismaInstance = new PrismaClient({ adapter });
  } else {
    const adapter = new PrismaBetterSqlite3({ url: dbUrl });
    prismaInstance = new PrismaClient({ adapter });
  }
  
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prismaInstance;
  }
}

export const db = prismaInstance;

// Automatically start background queue workers on database server-side bootstrap
if (typeof window === "undefined") {
  import("./queue")
    .then((mod) => {
      mod.initializeQueueWorkers();
    })
    .catch((err) => {
      console.error("Failed to initialize queue workers:", err);
    });
}
