import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding geographic data...');

  // 1. Create a County
  const nairobi = await prisma.county.upsert({
    where: { code: '047' },
    update: {},
    create: {
      code: '047',
      name: 'Nairobi',
    },
  });

  // 2. Create Constituencies within Nairobi
  const westlands = await prisma.constituency.upsert({
    where: { code: '047-01' },
    update: {},
    create: {
      code: '047-01',
      name: 'Westlands',
      countyId: nairobi.id,
    },
  });

  const dagorettiNorth = await prisma.constituency.upsert({
    where: { code: '047-02' },
    update: {},
    create: {
      code: '047-02',
      name: 'Dagoretti North',
      countyId: nairobi.id,
    },
  });

  // 3. Create Wards within Westlands
  await prisma.ward.upsert({
    where: { code: '047-01-01' },
    update: {},
    create: {
      code: '047-01-01',
      name: 'Kangemi',
      constituencyId: westlands.id,
    },
  });

  await prisma.ward.upsert({
    where: { code: '047-01-02' },
    update: {},
    create: {
      code: '047-01-02',
      name: 'Mountain View',
      constituencyId: westlands.id,
    },
  });

  // 4. Create Polling Centres within Kangemi
  const kangemiWard = await prisma.ward.findUnique({ where: { code: '047-01-01' } });
  
  if (kangemiWard) {
    await prisma.pollingCentre.upsert({
      where: { code: '047-01-01-001' },
      update: {},
      create: {
        code: '047-01-01-001',
        name: 'Kangemi Primary School',
        wardId: kangemiWard.id,
      },
    });
  }

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });