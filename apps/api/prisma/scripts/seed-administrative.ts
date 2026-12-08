import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';

type CountyInput = {
  code: string;
  name: string;
};

type ConstituencyInput = {
  code: string;
  officialCode: string;
  name: string;
  countyCode: string;
};

type WardInput = {
  code: string;
  officialCode: string;
  name: string;
  countyCode: string;
  constituencyCode: string;
};

type AdministrativeData = {
  source: Record<string, unknown>;
  counts: {
    sourceRowsParsed: number;
    counties: number;
    constituencies: number;
    wards: number;
  };
  counties: CountyInput[];
  constituencies: ConstituencyInput[];
  wards: WardInput[];
};

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');

function normalizeName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleUpperCase('en');
}

function fail(message: string): never {
  throw new Error(message);
}

async function main() {
  const dataPath = path.join(
    __dirname,
    '../seed-data/parsed/administrative-units.json',
  );

  if (!fs.existsSync(dataPath)) {
    fail(`Parsed administrative data not found: ${dataPath}`);
  }

  const data = JSON.parse(
    fs.readFileSync(dataPath, 'utf8'),
  ) as AdministrativeData;

  if (
    data.counties.length !== 47 ||
    data.constituencies.length !== 290 ||
    data.wards.length !== 1450
  ) {
    fail('Input counts do not match the expected Kenyan administrative totals.');
  }

  const [
    existingCounties,
    existingConstituencies,
    existingWards,
  ] = await Promise.all([
    prisma.county.findMany(),
    prisma.constituency.findMany({
      include: { county: true },
    }),
    prisma.ward.findMany({
      include: { constituency: { include: { county: true } } },
    }),
  ]);

  const countyByCode = new Map(
    existingCounties.map((item) => [item.code, item]),
  );

  const constituencyByCode = new Map(
    existingConstituencies.map((item) => [item.code, item]),
  );

  const wardByCode = new Map(
    existingWards.map((item) => [item.code, item]),
  );

  const matchedCounties = new Set<string>();
  const matchedConstituencies = new Set<string>();
  const matchedWards = new Set<string>();

  const countyPlan = data.counties.map((source) => {
    const existing = countyByCode.get(source.code);
    if (existing) matchedCounties.add(existing.id);

    return { source, existing };
  });

  const constituencyPlan = data.constituencies.map((source) => {
    const parent = countyByCode.get(source.countyCode);
    if (!parent) {
      // A parent may be new, so it will be created during the apply phase.
      if (!data.counties.some((c) => c.code === source.countyCode)) {
        fail(`Missing county ${source.countyCode} for ${source.name}`);
      }
    }

    const parentId = parent?.id;

    const byOfficialCode = existingConstituencies.filter(
      (item) => item.officialCode === source.officialCode,
    );

    if (byOfficialCode.length > 1) {
      fail(`Multiple existing constituencies use official code ${source.officialCode}`);
    }

    let existing = byOfficialCode[0];

    if (existing && parentId && existing.countyId !== parentId) {
      fail(
        `Constituency ${source.officialCode} exists under the wrong county.`,
      );
    }

    if (!existing && parentId) {
      const byName = existingConstituencies.filter(
        (item) =>
          item.countyId === parentId &&
          normalizeName(item.name) === normalizeName(source.name),
      );

      if (byName.length > 1) {
        fail(`Ambiguous existing constituency match: ${source.name}`);
      }

      existing = byName[0];
    }

    if (existing) {
      if (
        existing.officialCode &&
        existing.officialCode !== source.officialCode
      ) {
        fail(
          `Constituency ${existing.code} already has a different official code.`,
        );
      }

      matchedConstituencies.add(existing.id);
    } else {
      const codeCollision = constituencyByCode.get(source.code);
      if (codeCollision) {
        fail(
          `Cannot create constituency ${source.code}: internal code is already in use.`,
        );
      }
    }

    return { source, existing };
  });

  const wardPlan = data.wards.map((source) => {
    const sourceParent = constituencyPlan.find(
      (item) =>
        item.source.officialCode === source.constituencyCode &&
        item.source.countyCode === source.countyCode,
    );

    const parentConstituency = sourceParent?.existing;

    const byOfficialCode = existingWards.filter(
      (item) => item.officialCode === source.officialCode,
    );

    if (byOfficialCode.length > 1) {
      fail(`Multiple existing wards use official code ${source.officialCode}`);
    }

    let existing = byOfficialCode[0];

    if (
      existing &&
      (
        existing.constituency.officialCode !== source.constituencyCode ||
        existing.constituency.county.code !== source.countyCode
      )
    ) {
      fail(`Ward ${source.officialCode} exists under the wrong parent.`);
    }

    if (!existing && parentConstituency) {
      const byName = existingWards.filter(
        (item) =>
          item.constituencyId === parentConstituency.id &&
          normalizeName(item.name) === normalizeName(source.name),
      );

      if (byName.length > 1) {
        fail(`Ambiguous existing ward match: ${source.name}`);
      }

      existing = byName[0];
    }

    if (existing) {
      if (
        existing.officialCode &&
        existing.officialCode !== source.officialCode
      ) {
        fail(`Ward ${existing.code} already has a different official code.`);
      }

      matchedWards.add(existing.id);
    } else {
      const codeCollision = wardByCode.get(source.code);
      if (codeCollision) {
        fail(
          `Cannot create ward ${source.code}: internal code is already in use.`,
        );
      }
    }

    // These checks also validate the source hierarchy before any writes.
    if (!data.counties.some((c) => c.code === source.countyCode)) {
      fail(`Missing county ${source.countyCode} for ward ${source.name}`);
    }

    if (
      !data.constituencies.some(
        (c) =>
          c.officialCode === source.constituencyCode &&
          c.countyCode === source.countyCode,
      )
    ) {
      fail(`Missing constituency parent for ward ${source.name}`);
    }

    return { source, existing };
  });

  const countyCreates = countyPlan.filter((item) => !item.existing).length;
  const constituencyCreates = constituencyPlan.filter(
    (item) => !item.existing,
  ).length;
  const wardCreates = wardPlan.filter((item) => !item.existing).length;

  const constituencyUpdates = constituencyPlan.filter(
    (item) =>
      item.existing &&
      item.existing.officialCode !== item.source.officialCode,
  ).length;

  const wardUpdates = wardPlan.filter(
    (item) =>
      item.existing &&
      item.existing.officialCode !== item.source.officialCode,
  ).length;

  console.log('\n===== ADMINISTRATIVE SEED REVIEW =====');
  console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Source rows: ${data.counts.sourceRowsParsed}`);
  console.log(`Source: ${JSON.stringify(data.source)}`);
  console.log('');
  console.log('Existing records matched:');
  console.log(`  Counties:       ${matchedCounties.size}`);
  console.log(`  Constituencies: ${matchedConstituencies.size}`);
  console.log(`  Wards:          ${matchedWards.size}`);
  console.log('');
  console.log('Planned creations:');
  console.log(`  Counties:       ${countyCreates}`);
  console.log(`  Constituencies: ${constituencyCreates}`);
  console.log(`  Wards:          ${wardCreates}`);
  console.log('');
  console.log('Planned official-code updates:');
  console.log(`  Constituencies: ${constituencyUpdates}`);
  console.log(`  Wards:          ${wardUpdates}`);

  if (!APPLY) {
    console.log('\nDry run complete. No database records were changed.');
    console.log('Review the plan, then use --apply to execute it.');
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      const countyIds = new Map<string, string>();

      for (const item of data.counties) {
        const existing = await tx.county.findUnique({
          where: { code: item.code },
        });

        const record = existing
          ? existing
          : await tx.county.create({
              data: {
                code: item.code,
                name: item.name,
              },
            });

        // Existing county names are deliberately preserved.
        countyIds.set(item.code, record.id);
      }

      const constituencyIds = new Map<string, string>();

      for (const item of data.constituencies) {
        const countyId = countyIds.get(item.countyCode);
        if (!countyId) fail(`County ID unavailable for ${item.name}`);

        let existing = await tx.constituency.findFirst({
          where: { officialCode: item.officialCode },
        });

        if (!existing) {
          existing = await tx.constituency.findFirst({
            where: {
              countyId,
              name: { equals: item.name, mode: 'insensitive' },
            },
          });
        }

        const record = existing
          ? await tx.constituency.update({
              where: { id: existing.id },
              data: {
                officialCode: item.officialCode,
              },
            })
          : await tx.constituency.create({
              data: {
                code: item.code,
                officialCode: item.officialCode,
                name: item.name,
                countyId,
              },
            });

        if (record.countyId !== countyId) {
          fail(`Constituency ${item.officialCode} has an incorrect county.`);
        }

        constituencyIds.set(item.officialCode, record.id);
      }

      for (const item of data.wards) {
        const constituencyId = constituencyIds.get(item.constituencyCode);
        if (!constituencyId) {
          fail(`Constituency ID unavailable for ward ${item.name}`);
        }

        let existing = await tx.ward.findFirst({
          where: { officialCode: item.officialCode },
        });

        if (!existing) {
          existing = await tx.ward.findFirst({
            where: {
              constituencyId,
              name: { equals: item.name, mode: 'insensitive' },
            },
          });
        }

        if (existing) {
          if (existing.constituencyId !== constituencyId) {
            fail(`Ward ${item.officialCode} has an incorrect constituency.`);
          }

          await tx.ward.update({
            where: { id: existing.id },
            data: {
              officialCode: item.officialCode,
            },
          });
        } else {
          await tx.ward.create({
            data: {
              code: item.code,
              officialCode: item.officialCode,
              name: item.name,
              constituencyId,
            },
          });
        }
      }
    },
    {
      maxWait: 10000,
      timeout: 120000,
    },
  );

  console.log('\nAdministrative seed transaction committed.');

  const [counties, constituencies, wards] = await Promise.all([
    prisma.county.count(),
    prisma.constituency.count(),
    prisma.ward.count(),
  ]);

  console.log('\n===== POST-IMPORT COUNTS =====');
  console.log(`Counties:       ${counties}`);
  console.log(`Constituencies: ${constituencies}`);
  console.log(`Wards:          ${wards}`);

  if (counties !== 47 || constituencies !== 290 || wards !== 1450) {
    fail('Post-import counts do not match expected totals. Investigate before proceeding.');
  }

  console.log('\nAdministrative reference seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('\nAdministrative seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
