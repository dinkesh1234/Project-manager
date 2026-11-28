import { PrismaClient } from '@prisma/client';

// Single shared PrismaClient instance to avoid exhausting connection pools in dev.
export const prisma = new PrismaClient();
