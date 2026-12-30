import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/seed-runner";

const prisma = new PrismaClient();

seedDatabase(prisma)
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
