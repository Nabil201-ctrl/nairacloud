import { PrismaClient, PlanStatus, Role, UserStatus, NodeStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const plans = [
    {
      name: 'FREE',
      slug: 'free',
      description: 'Always-on micro instance for trying NairaCloud. Limited capacity.',
      cpu: 0.5,
      ramMb: 512,
      storageGb: 10,
      priceNgn: 0,
      status: PlanStatus.LIMITED,
      sortOrder: 0,
    },
    {
      name: 'STARTER',
      slug: 'starter',
      description: '1 vCPU / 1 GB RAM — good for a small site or bot.',
      cpu: 1,
      ramMb: 1024,
      storageGb: 20,
      priceNgn: 3500,
      status: PlanStatus.ACTIVE,
      sortOrder: 1,
    },
    {
      name: 'BASIC',
      slug: 'basic',
      description: '1 vCPU / 2 GB RAM — typical production landing or API.',
      cpu: 1,
      ramMb: 2048,
      storageGb: 40,
      priceNgn: 7000,
      status: PlanStatus.ACTIVE,
      sortOrder: 2,
    },
    {
      name: 'STANDARD',
      slug: 'standard',
      description: '2 vCPU / 4 GB RAM — apps, CI runners, small databases.',
      cpu: 2,
      ramMb: 4096,
      storageGb: 80,
      priceNgn: 14000,
      status: PlanStatus.ACTIVE,
      sortOrder: 3,
    },
    {
      name: 'PRO',
      slug: 'pro',
      description: '4 vCPU / 8 GB RAM — heavier workloads.',
      cpu: 4,
      ramMb: 8192,
      storageGb: 160,
      priceNgn: 28000,
      status: PlanStatus.ACTIVE,
      sortOrder: 4,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      update: plan,
      create: plan,
    });
  }

  // NODE-01 InterServer, NODE-02 Contabo — match current 2-node Bootstrap Cloud.
  // Reserved capacity keeps the host itself healthy.
  await prisma.node.upsert({
    where: { name: 'NODE-01' },
    update: {},
    create: {
      name: 'NODE-01',
      provider: 'interserver',
      region: 'us-east',
      hostname: 'node-01.nairacloud.internal',
      totalCpu: 8,
      totalRamMb: 32768,
      totalStorageGb: 500,
      reservedCpu: 1,
      reservedRamMb: 4096,
      reservedStorageGb: 50,
      status: NodeStatus.ONLINE,
    },
  });

  await prisma.node.upsert({
    where: { name: 'NODE-02' },
    update: {},
    create: {
      name: 'NODE-02',
      provider: 'contabo',
      region: 'eu-central',
      hostname: 'node-02.nairacloud.internal',
      totalCpu: 8,
      totalRamMb: 32768,
      totalStorageGb: 500,
      reservedCpu: 1,
      reservedRamMb: 4096,
      reservedStorageGb: 50,
      status: NodeStatus.ONLINE,
    },
  });

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@nairacloud.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeAdmin!23';
  const adminName = process.env.SEED_ADMIN_NAME ?? 'NairaCloud Admin';

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        name: adminName,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        notificationSettings: { create: {} },
      },
    });
    await prisma.organization.create({
      data: {
        name: `${adminName}'s org`,
        ownerId: admin.id,
        members: { create: { userId: admin.id, role: 'owner' } },
      },
    });
    // eslint-disable-next-line no-console
    console.log(`Seeded admin ${adminEmail}`);
  }

  const defaults: Array<{ key: string; value: unknown }> = [
    {
      key: 'signup.enabled',
      value: true,
    },
    {
      key: 'maintenance.banner',
      value: null,
    },
    {
      key: 'firewall.block_smtp_25',
      value: true,
    },
    {
      key: 'images.allowed',
      value: ['ubuntu-22.04', 'ubuntu-24.04', 'debian-12', 'almalinux-9'],
    },
    {
      key: 'status.cache_ttl_seconds',
      value: 30,
    },
  ];
  for (const s of defaults) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value as object },
    });
  }

  // eslint-disable-next-line no-console
  console.log('Seed complete.');
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
