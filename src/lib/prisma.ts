import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to initialize Prisma.");
}

const adapter = new PrismaPg({
  connectionString,
  // Close unused connections quickly: the pooler or a network cut can
  // silently kill them, and a dead connection makes requests hang.
  idleTimeoutMillis: 10_000,
  // Give up (instead of hanging) if a new connection takes too long.
  connectionTimeoutMillis: 10_000,
  // Lets the system detect a dead connection.
  keepAlive: true,
});

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    // The database is far away (Supabase, eu-north-1): give a transaction
    // time to get a connection (maxWait) and to finish (timeout), in ms.
    transactionOptions: { maxWait: 10_000, timeout: 20_000 },
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;