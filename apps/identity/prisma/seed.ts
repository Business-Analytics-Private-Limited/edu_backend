/**
 * Fills the Identity service's database with what every installation needs (`npm run db:seed`,
 * safe to repeat): the first super admin account (from SEED_SUPER_ADMIN_EMAIL /
 * SEED_SUPER_ADMIN_PASSWORD). The predefined roles are written when the service starts.
 */
import { PrismaClient } from '@eduplatform/prisma-identity';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log('No SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD: no super admin created.');
    return;
  }
  const existing = await prisma.superAdmin.findUnique({ where: { email } });
  if (existing) {
    console.log(`Super admin ${email} already exists (password unchanged).`);
    return;
  }
  await prisma.superAdmin.create({
    data: { name: 'Super Admin', email, passwordHash: await bcrypt.hash(password, 10) },
  });
  console.log(`Super admin created: ${email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
