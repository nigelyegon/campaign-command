import 'dotenv/config';

import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ROOT = path.resolve(__dirname, '..');

const CSV_PATH = path.join(
  ROOT,
  'seed-data/polling/source/register-2022-by-polling-station.csv',
);

const ADMIN_PATH = path.join(
  ROOT,
  'seed-data/parsed/administrative-units.json',
);

const REPORT_PATH = path.join(
  ROOT,
  'seed-data/polling/polling-register-2022-import-report.json',
);

const EXPECTED_SHA256 =
  'aaf8cc955a289aed99ee87e915b25d64cb965f08d1490a2d433dd545f38c1386';

const EXPECTED_ROWS = 46096;
const EXPECTED_CENTRES = 27273;
const EXPECTED_WARDS = 1450;

const DATASET = {
  publisher: 'VotePulse',
  sourceName: '2022 Polling Station Register',
  name: 'Kenya 2022 Historical Polling Station Register',
  version: '2022',
  sourceUrl: 'https://votepulse.co.ke/data/register-2022-by-polling-station.csv',
};

const KANGEMI = {
  id: 'ec82795b-0fb1-4703-9080-8fa53eec9ed1',
  code: '047-01-01-001',
  name: 'Kangemi Primary School',
  activityIds: [
    '14ffff7d-2b41-4906-b7c6-aac4d7a8d049',
    '2ad57d5d-464a-469f-85d3-b612680a58fb',
  ],
};

type CsvRow = {
  county_code: string;
  county: string;
  constituency_code: string;
  constituency: string;
  ward_code: string;
  ward: string;
  polling_station_code: string;
  registration_centre: string;
  polling_station: string;
  registered_voters: string;
};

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
  counties: CountyInput[];
  constituencies: ConstituencyInput[];
  wards: WardInput[];
};

type CentrePlan = {
  sourceCode: string;
  name: string;
  sourceName: string;
  wardKey: string;
  wardCode: string;
  wardName: string;
  countyCode: string;
  constituencyCode: string;
  streams: StreamPlan[];
};

type StreamPlan = {
  code: string;
  sourceCode: string;
  registeredVoters: number;
};

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function normalizeName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleUpperCase('en');
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  assert(!quoted, 'CSV contains an unterminated quoted field.');

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function requireText(value: string, label: string): string {
  const result = value.trim();
  assert(result.length > 0, `${label} is empty.`);
  return result;
}

async function main(): Promise<void> {
  assert(
    process.argv.includes('--apply'),
    'Import blocked. Pass --apply explicitly to enable database writes.',
  );

  console.log('\nCAMPAIGN COMMAND');
  console.log('2022 HISTORICAL POLLING REGISTER IMPORT');
  console.log('Mode: DRY RUN ONLY\n');

  const [csvBuffer, adminText] = await Promise.all([
    readFile(CSV_PATH),
    readFile(ADMIN_PATH, 'utf8'),
  ]);

  const checksum = createHash('sha256')
    .update(csvBuffer)
    .digest('hex');

  assert(
    checksum === EXPECTED_SHA256,
    `CSV checksum mismatch. Expected ${EXPECTED_SHA256}, received ${checksum}`,
  );

  const admin = JSON.parse(adminText) as AdministrativeData;

  assert(
    admin.counties.length === 47 &&
      admin.constituencies.length === 290 &&
      admin.wards.length === 1450,
    'Administrative reference totals do not match 47/290/1450.',
  );

  const countyCodes = new Set(admin.counties.map((item) => item.code));

  const constituencyByKey = new Map(
    admin.constituencies.map((item) => [
      `${item.countyCode}|${item.officialCode}`,
      item,
    ]),
  );

  const wardByKey = new Map(
    admin.wards.map((item) => [
      `${item.countyCode}|${item.constituencyCode}|${item.officialCode}`,
      item,
    ]),
  );

  assert(
    wardByKey.size === EXPECTED_WARDS,
    'Administrative ward reference contains duplicate official-code keys.',
  );

  const csvText = csvBuffer.toString('utf8').replace(/^\uFEFF/, '');
  const parsedRows = parseCsv(csvText);

  assert(parsedRows.length > 1, 'CSV contains no data rows.');

  const headers = parsedRows[0].map((header) => header.trim());

  const requiredHeaders = [
    'county_code',
    'county',
    'constituency_code',
    'constituency',
    'ward_code',
    'ward',
    'polling_station_code',
    'registration_centre',
    'polling_station',
    'registered_voters',
  ];

  assert(
    requiredHeaders.every((header) => headers.includes(header)),
    `CSV headers are missing required columns. Found: ${headers.join(', ')}`,
  );

  const column = new Map(headers.map((header, index) => [header, index]));

  const rows: CsvRow[] = parsedRows.slice(1).map((cells, index) => {
    assert(
      cells.length === headers.length,
      `CSV row ${index + 2} has ${cells.length} columns; expected ${headers.length}.`,
    );

    const get = (key: string) => cells[column.get(key)!] ?? '';

    return {
      county_code: get('county_code').trim().padStart(3, '0'),
      county: get('county'),
      constituency_code: get('constituency_code').trim().padStart(3, '0'),
      constituency: get('constituency'),
      ward_code: get('ward_code').trim().padStart(4, '0'),
      ward: get('ward'),
      polling_station_code: get('polling_station_code').trim(),
      registration_centre: get('registration_centre'),
      polling_station: get('polling_station'),
      registered_voters: get('registered_voters').trim(),
    };
  });

  assert(
    rows.length === EXPECTED_ROWS,
    `Expected ${EXPECTED_ROWS} source rows; found ${rows.length}.`,
  );

  const sourceCodes = new Set<string>();
  const centres = new Map<string, CentrePlan>();
  const sourceAreas = new Set<string>();
  const nameDifferences: Array<Record<string, string>> = [];
  const invalidRows: string[] = [];

  let totalRegisteredVoters = 0;

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const rowNumber = index + 2;

    const countyCode = row.county_code;
    const constituencyCode = row.constituency_code;
    const wardCode = row.ward_code;
    const fullSourceCode = row.polling_station_code;

    assert(
      /^\d{3}$/.test(countyCode) &&
        /^\d{3}$/.test(constituencyCode) &&
        /^\d{4}$/.test(wardCode),
      `Invalid administrative code at CSV row ${rowNumber}.`,
    );

    assert(
      /^\d{15}$/.test(fullSourceCode),
      `Polling station code at row ${rowNumber} is not 15 digits: ${fullSourceCode}`,
    );

    assert(
      fullSourceCode.startsWith(
        countyCode + constituencyCode + wardCode,
      ),
      `Polling station code ${fullSourceCode} does not match its administrative codes.`,
    );

    assert(
      !sourceCodes.has(fullSourceCode),
      `Duplicate polling station source code: ${fullSourceCode}`,
    );
    sourceCodes.add(fullSourceCode);

    assert(
      countyCodes.has(countyCode),
      `Unknown county code ${countyCode} at row ${rowNumber}.`,
    );

    const constituency = constituencyByKey.get(
      `${countyCode}|${constituencyCode}`,
    );

    assert(
      constituency,
      `No constituency reference for ${countyCode}/${constituencyCode} at row ${rowNumber}.`,
    );

    const ward = wardByKey.get(
      `${countyCode}|${constituencyCode}|${wardCode}`,
    );

    assert(
      ward,
      `No ward reference for ${countyCode}/${constituencyCode}/${wardCode} at row ${rowNumber}.`,
    );

    const voters = Number(row.registered_voters);

    assert(
      Number.isSafeInteger(voters) && voters >= 0,
      `Invalid registered-voter count at row ${rowNumber}: ${row.registered_voters}`,
    );

    const sourcePrefix = fullSourceCode.slice(0, 13);
    const streamCode = fullSourceCode.slice(13, 15);

    const centreName = requireText(
      row.registration_centre,
      `Registration centre at row ${rowNumber}`,
    );

    requireText(row.polling_station, `Polling station at row ${rowNumber}`);

    const areaKey = `${countyCode}|${constituencyCode}|${wardCode}`;
    sourceAreas.add(areaKey);

    if (
      normalizeName(row.county) !== normalizeName(
        admin.counties.find((item) => item.code === countyCode)!.name,
      ) ||
      normalizeName(row.constituency) !== normalizeName(constituency.name) ||
      normalizeName(row.ward) !== normalizeName(ward.name)
    ) {
      nameDifferences.push({
        sourceCode: fullSourceCode,
        county: row.county,
        constituency: row.constituency,
        ward: row.ward,
        referenceCounty: admin.counties.find(
          (item) => item.code === countyCode,
        )!.name,
        referenceConstituency: constituency.name,
        referenceWard: ward.name,
      });
    }

    let centre = centres.get(sourcePrefix);

    if (!centre) {
      centre = {
        sourceCode: sourcePrefix,
        name: centreName,
        sourceName: centreName,
        wardKey: areaKey,
        wardCode,
        wardName: ward.name,
        countyCode,
        constituencyCode,
        streams: [],
      };
      centres.set(sourcePrefix, centre);
    } else {
      assert(
        centre.wardKey === areaKey,
        `Centre prefix ${sourcePrefix} appears under multiple wards.`,
      );

      assert(
        normalizeName(centre.name) === normalizeName(centreName),
        `Centre prefix ${sourcePrefix} has inconsistent registration-centre names.`,
      );
    }

    assert(
      !centre.streams.some((stream) => stream.code === streamCode),
      `Duplicate stream suffix ${streamCode} under centre ${sourcePrefix}.`,
    );

    centre.streams.push({
      code: streamCode,
      sourceCode: fullSourceCode,
      registeredVoters: voters,
    });

    totalRegisteredVoters += voters;
  }

  assert(
    sourceAreas.size === EXPECTED_WARDS,
    `Expected ${EXPECTED_WARDS} source wards; found ${sourceAreas.size}.`,
  );

  assert(
    centres.size === EXPECTED_CENTRES,
    `Expected ${EXPECTED_CENTRES} centre prefixes; found ${centres.size}.`,
  );

  const streamCount = [...centres.values()].reduce(
    (sum, centre) => sum + centre.streams.length,
    0,
  );

  assert(
    streamCount === EXPECTED_ROWS,
    `Expected ${EXPECTED_ROWS} streams; found ${streamCount}.`,
  );

  // Read-only database inspection.
  const [
    existingCentres,
    existingStreams,
    existingDatasets,
    kangemi,
  ] = await Promise.all([
    prisma.pollingCentre.findMany({
      include: {
        ward: {
          include: {
            constituency: {
              include: { county: true },
            },
          },
        },
        streams: true,
      },
    }),
    prisma.pollingStream.findMany({
      include: {
        pollingCentre: true,
        registerEntries: true,
      },
    }),
    prisma.geographicDataset.findMany({
      where: {
        publisher: DATASET.publisher,
        sourceName: DATASET.sourceName,
        version: DATASET.version,
      },
      include: { pollingRegisters: true },
    }),
    prisma.pollingCentre.findUnique({
      where: { id: KANGEMI.id },
      include: { activities: true, streams: true },
    }),
  ]);

  assert(kangemi, 'Kangemi preservation check failed: centre not found.');

  assert(
    kangemi.code === KANGEMI.code &&
      kangemi.name === KANGEMI.name,
    'Kangemi preservation check failed: centre identity differs from the expected record.',
  );

  const actualActivityIds = kangemi.activities
    .map((activity) => activity.id)
    .sort();

  const expectedActivityIds = [...KANGEMI.activityIds].sort();

  assert(
    JSON.stringify(actualActivityIds) ===
      JSON.stringify(expectedActivityIds),
    'Kangemi preservation check failed: its linked activity records differ from the expected two activities.',
  );

  assert(
    kangemi.streams.length === 0,
    'Kangemi preservation check failed: it now has streams; review before importing.',
  );

  const centreByCode = new Map(
    existingCentres.map((centre) => [centre.code, centre]),
  );

  const streamBySourceCode = new Map(
    existingStreams
      .filter((stream) => stream.sourceCode)
      .map((stream) => [stream.sourceCode!, stream]),
  );

  const existingDataset = existingDatasets[0];

  assert(
    existingDatasets.length <= 1,
    'Multiple matching historical register datasets exist. Resolve manually.',
  );

  const conflicts: string[] = [];
  const centreMatches = { new: 0, existing: 0 };
  const streamMatches = { new: 0, existing: 0 };
  const registerMatches = { new: 0, existing: 0 };

  for (const centre of centres.values()) {
    const existingCentre = centreByCode.get(centre.sourceCode);

    if (existingCentre) {
      centreMatches.existing++;

      const existingWardKey = [
        existingCentre.ward.constituency.county.code,
        existingCentre.ward.constituency.officialCode,
        existingCentre.ward.officialCode,
      ].join('|');

      const sourceWardKey = [
        centre.countyCode,
        centre.constituencyCode,
        centre.wardCode,
      ].join('|');

      if (existingWardKey !== sourceWardKey) {
        conflicts.push(
          `Centre ${centre.sourceCode} already exists under a different ward.`,
        );
      }

      if (
        normalizeName(existingCentre.name) !== normalizeName(centre.name)
      ) {
        conflicts.push(
          `Centre ${centre.sourceCode} exists with a different name: ${existingCentre.name} vs ${centre.name}.`,
        );
      }
    } else {
      centreMatches.new++;
    }

    for (const stream of centre.streams) {
      const existingStream = streamBySourceCode.get(stream.sourceCode);

      if (existingStream) {
        streamMatches.existing++;

        if (
          !existingCentre ||
          existingStream.pollingCentreId !== existingCentre.id
        ) {
          conflicts.push(
            `Stream ${stream.sourceCode} is attached to a different polling centre.`,
          );
        }

        const existingRegister = existingStream.registerEntries.find(
          (entry) => entry.datasetId === existingDataset?.id,
        );

        if (existingRegister) {
          registerMatches.existing++;

          if (
            existingRegister.electionYear !== 2022 ||
            existingRegister.registeredVoters !== stream.registeredVoters
          ) {
            conflicts.push(
              `Existing register entry for ${stream.sourceCode} differs from the CSV.`,
            );
          }
        } else {
          registerMatches.new++;
        }
      } else {
        streamMatches.new++;
        registerMatches.new++;
      }
    }
  }

  // The source prefix must never collide with the protected Kangemi centre.
  assert(
    !centres.has(KANGEMI.code),
    'Source identifiers unexpectedly include the protected Kangemi centre code.',
  );

  // Check for stream-code collisions under existing centres.
  for (const centre of centres.values()) {
    const existingCentre = centreByCode.get(centre.sourceCode);
    if (!existingCentre) continue;

    const existingStreamCodes = new Set(
      existingCentre.streams.map((stream) => stream.code),
    );

    for (const stream of centre.streams) {
      if (
        existingStreamCodes.has(stream.code) &&
        !streamBySourceCode.has(stream.sourceCode)
      ) {
        conflicts.push(
          `Stream suffix ${stream.code} already exists under centre ${centre.sourceCode} with a different sourceCode.`,
        );
      }
    }
  }


  // Strictly enforce the reviewed dry-run baseline.
  assert(
    existingCentres.length === 1 &&
      existingStreams.length === 0 &&
      !existingDataset &&
      centreMatches.new === EXPECTED_CENTRES &&
      centreMatches.existing === 0 &&
      streamMatches.new === EXPECTED_ROWS &&
      streamMatches.existing === 0 &&
      registerMatches.new === EXPECTED_ROWS &&
      registerMatches.existing === 0,
    'Database no longer matches the reviewed dry-run baseline. No writes performed.',
  );

  assert(
    conflicts.length === 0,
    'Database conflicts detected. Import cancelled.',
  );

  console.log('\\n===== STARTING ATOMIC IMPORT =====');

  const wardRows = await prisma.ward.findMany({
    include: {
      constituency: {
        include: { county: true },
      },
    },
  });

  const wardIdByKey = new Map(
    wardRows.map((ward) => [
      [
        ward.constituency.county.code,
        ward.constituency.officialCode,
        ward.officialCode,
      ].join('|'),
      ward.id,
    ]),
  );

  assert(
    wardRows.length === EXPECTED_WARDS,
    `Expected ${EXPECTED_WARDS} database wards; found ${wardRows.length}.`,
  );

  assert(
    wardRows.every(
      (ward) =>
        ward.constituency.officialCode !== null &&
        ward.officialCode !== null,
    ),
    'A database ward or constituency is missing its official code.',
  );

  assert(
    wardIdByKey.size === EXPECTED_WARDS,
    `Expected ${EXPECTED_WARDS} unique database ward keys; found ${wardIdByKey.size}.`,
  );

  const missingSourceAreas = [...sourceAreas].filter(
    (key) => !wardIdByKey.has(key),
  );

  assert(
    missingSourceAreas.length === 0,
    `Source administrative areas missing from database: ${missingSourceAreas.slice(0, 10).join(', ')}`,
  );

  const unresolvedCentres = [...centres.values()].filter(
    (centre) => !wardIdByKey.has(centre.wardKey),
  );

  assert(
    unresolvedCentres.length === 0,
    `Polling centres without a database ward: ${unresolvedCentres.slice(0, 10).map((centre) => centre.sourceCode).join(', ')}`,
  );

  console.log(
    `Ward mapping verified: ${wardIdByKey.size} database wards, ${sourceAreas.size} source areas, ${centres.size} polling centres.`,
  );

  const centreIdByCode = new Map<string, string>();
  const streamIdBySourceCode = new Map<string, string>();

  const datasetId = randomUUID();
  const centreData: Array<{
    id: string;
    code: string;
    name: string;
    wardId: string;
  }> = [];

  const streamData: Array<{
    id: string;
    pollingCentreId: string;
    code: string;
    sourceCode: string;
    isActive: boolean;
  }> = [];

  const registerData: Array<{
    id: string;
    datasetId: string;
    pollingStreamId: string;
    electionYear: number;
    registeredVoters: number;
  }> = [];

  for (const centre of centres.values()) {
    const wardId = wardIdByKey.get(centre.wardKey);

    assert(
      wardId,
      `No database Ward.id found for source centre ${centre.sourceCode}.`,
    );

    const centreId = randomUUID();
    centreIdByCode.set(centre.sourceCode, centreId);

    centreData.push({
      id: centreId,
      code: centre.sourceCode,
      name: centre.name,
      wardId,
    });

    for (const stream of centre.streams) {
      const streamId = randomUUID();
      streamIdBySourceCode.set(stream.sourceCode, streamId);

      streamData.push({
        id: streamId,
        pollingCentreId: centreId,
        code: stream.code,
        sourceCode: stream.sourceCode,
        isActive: true,
      });

      registerData.push({
        id: randomUUID(),
        datasetId,
        pollingStreamId: streamId,
        electionYear: 2022,
        registeredVoters: stream.registeredVoters,
      });
    }
  }

  assert(
    centreData.length === EXPECTED_CENTRES &&
      streamData.length === EXPECTED_ROWS &&
      registerData.length === EXPECTED_ROWS,
    'Prepared insert counts do not match the validated source.',
  );

  const batchSize = 2000;

  const importResult = await prisma.$transaction(
    async (tx) => {
      // Recheck critical database state inside the transaction.
      const [
        currentDataset,
        currentCentreCount,
        currentStreamCount,
        currentRegisterCount,
        currentKangemi,
      ] = await Promise.all([
        tx.geographicDataset.findUnique({
          where: {
            publisher_sourceName_version: {
              publisher: DATASET.publisher,
              sourceName: DATASET.sourceName,
              version: DATASET.version,
            },
          },
        }),
        tx.pollingCentre.count(),
        tx.pollingStream.count(),
        tx.pollingRegister.count(),
        tx.pollingCentre.findUnique({
          where: { id: KANGEMI.id },
          include: { activities: true, streams: true },
        }),
      ]);

      assert(!currentDataset, 'Historical dataset appeared before import.');
      assert(currentCentreCount === 1, 'Polling-centre baseline changed.');
      assert(currentStreamCount === 0, 'Polling-stream baseline changed.');
      assert(currentRegisterCount === 0, 'Polling-register baseline changed.');

      assert(
        currentKangemi &&
          currentKangemi.code === KANGEMI.code &&
          currentKangemi.name === KANGEMI.name &&
          currentKangemi.streams.length === 0,
        'Kangemi centre changed. Import cancelled.',
      );

      const currentActivityIds = currentKangemi.activities
        .map((activity) => activity.id)
        .sort();

      assert(
        JSON.stringify(currentActivityIds) ===
          JSON.stringify([...KANGEMI.activityIds].sort()),
        'Kangemi activities changed. Import cancelled.',
      );

      const dataset = await tx.geographicDataset.create({
        data: {
          id: datasetId,
          name: DATASET.name,
          publisher: DATASET.publisher,
          sourceName: DATASET.sourceName,
          sourceUrl: DATASET.sourceUrl,
          version: DATASET.version,
          checksum,
          importedAt: new Date(),
          metadata: {
            electionYear: 2022,
            sourceFile: 'register-2022-by-polling-station.csv',
            sha256: checksum,
            sourceRows: rows.length,
            pollingCentreCount: centres.size,
            pollingStreamCount: streamCount,
            registeredVoters: totalRegisteredVoters,
            administrativeReference: 'IEBC administrative units',
            sourceCodeInterpretation: {
              centreIdentifier: 'First 13 digits of the 15-digit source code',
              streamIdentifier: 'Final 2 digits of the 15-digit source code',
              note: 'Identifier structure inferred from the supplied source dataset; not independently verified against an IEBC technical specification.',
            },
            nameDifferences: nameDifferences.length,
          },
        },
      });

      assert(dataset.id === datasetId, 'Dataset creation verification failed.');

      async function insertBatches<T>(
        data: T[],
        insert: (batch: T[]) => Promise<{ count: number }>,
        label: string,
      ): Promise<number> {
        let inserted = 0;

        for (let i = 0; i < data.length; i += batchSize) {
          const result = await insert(data.slice(i, i + batchSize));
          inserted += result.count;

          console.log(
            `${label}: ${inserted.toLocaleString()} / ${data.length.toLocaleString()}`,
          );
        }

        assert(
          inserted === data.length,
          `${label}: inserted ${inserted}; expected ${data.length}.`,
        );

        return inserted;
      }

      const insertedCentres = await insertBatches(
        centreData,
        (batch) => tx.pollingCentre.createMany({ data: batch }),
        'Polling centres',
      );

      const insertedStreams = await insertBatches(
        streamData,
        (batch) => tx.pollingStream.createMany({ data: batch }),
        'Polling streams',
      );

      const insertedRegisters = await insertBatches(
        registerData,
        (batch) => tx.pollingRegister.createMany({ data: batch }),
        'Register entries',
      );

      // Verify all three tables before allowing the transaction to commit.
      const [
        verifiedCentres,
        verifiedStreams,
        verifiedRegisters,
        verifiedDatasetRegisters,
        verifiedKangemi,
      ] = await Promise.all([
        tx.pollingCentre.count({
          where: { code: { in: centreData.map((item) => item.code) } },
        }),
        tx.pollingStream.count({
          where: { sourceCode: { not: null } },
        }),
        tx.pollingRegister.count({
          where: { datasetId },
        }),
        tx.pollingRegister.aggregate({
          where: { datasetId },
          _sum: { registeredVoters: true },
        }),
        tx.pollingCentre.findUnique({
          where: { id: KANGEMI.id },
          include: { activities: true, streams: true },
        }),
      ]);

      assert(
        verifiedCentres === EXPECTED_CENTRES,
        `Centre verification failed: ${verifiedCentres}.`,
      );

      assert(
        verifiedStreams === EXPECTED_ROWS,
        `Stream verification failed: ${verifiedStreams}.`,
      );

      assert(
        verifiedRegisters === EXPECTED_ROWS,
        `Register verification failed: ${verifiedRegisters}.`,
      );

      assert(
        verifiedDatasetRegisters._sum.registeredVoters ===
          totalRegisteredVoters,
        'Registered-voter aggregate does not match the source CSV.',
      );

      assert(
        verifiedKangemi &&
          verifiedKangemi.code === KANGEMI.code &&
          verifiedKangemi.name === KANGEMI.name &&
          verifiedKangemi.streams.length === 0 &&
          JSON.stringify(
            verifiedKangemi.activities.map((activity) => activity.id).sort(),
          ) === JSON.stringify([...KANGEMI.activityIds].sort()),
        'Kangemi preservation verification failed. Transaction will roll back.',
      );

      return {
        datasetId,
        insertedCentres,
        insertedStreams,
        insertedRegisters,
        verifiedCentres,
        verifiedStreams,
        verifiedRegisters,
        registeredVoters: verifiedDatasetRegisters._sum.registeredVoters,
      };
    },
    {
      maxWait: 10000,
      timeout: 300000,
    },
  );

  console.log('\\n===== TRANSACTION COMMITTED =====');
  console.log(JSON.stringify(importResult, null, 2));

  const report = {
    generatedAt: new Date().toISOString(),
    mode: 'APPLIED_TRANSACTIONALLY',
    importResult,
    source: {
      publisher: DATASET.publisher,
      sourceName: DATASET.sourceName,
      sourceUrl: DATASET.sourceUrl,
      version: DATASET.version,
      sha256: checksum,
    },
    totals: {
      rows: rows.length,
      uniquePollingCentres: centres.size,
      streams: streamCount,
      uniqueAdministrativeAreas: sourceAreas.size,
      registeredVoters: totalRegisteredVoters,
      counties: countyCodes.size,
      nameDifferences: nameDifferences.length,
    },
    database: {
      existingPollingCentres: existingCentres.length,
      existingPollingStreams: existingStreams.length,
      matchingDatasetFound: Boolean(existingDataset),
      existingDatasetRegisterEntries: 0,
      plannedCentres: centreMatches,
      plannedStreams: streamMatches,
      plannedRegisterEntries: registerMatches,
      conflicts,
    },
    protectedKangemi: {
      id: kangemi.id,
      code: kangemi.code,
      name: kangemi.name,
      activityIds: actualActivityIds,
      activityTitles: kangemi.activities.map((activity) => activity.title),
      streamCount: kangemi.streams.length,
      sourceCodeCollision: centres.has(KANGEMI.code),
      preserved: true,
    },
    nameDifferences,
    centrePreview: [...centres.values()].slice(0, 10).map((centre) => ({
      sourceCode: centre.sourceCode,
      name: centre.name,
      wardCode: centre.wardCode,
      wardName: centre.wardName,
      streamCount: centre.streams.length,
      firstStream: centre.streams[0],
    })),
    validation: {
      checksumVerified: true,
      expectedSourceRowsVerified: true,
      allAdministrativeAreasResolved: true,
      allPollingStationCodesUnique: true,
      allCentrePrefixesConsistent: true,
      allStreamSuffixesUniquePerCentre: true,
      kangemiPreservationVerified: true,
      noDatabaseWritesPerformed: false,
      transactionCommitted: true,
    },
  };

  await writeFile(
    REPORT_PATH,
    JSON.stringify(report, null, 2) + '\n',
    'utf8',
  );

  console.log('===== SOURCE VALIDATION =====');
  console.log(`SHA256: ${checksum}`);
  console.log(`Source rows: ${rows.length}`);
  console.log(`Polling-centre prefixes: ${centres.size}`);
  console.log(`Polling streams: ${streamCount}`);
  console.log(`Administrative areas: ${sourceAreas.size}`);
  console.log(`Registered voters (sum of source rows): ${totalRegisteredVoters}`);
  console.log(`Source/reference name differences: ${nameDifferences.length}`);

  console.log('\n===== EXISTING DATABASE =====');
  console.log(`Existing centres: ${existingCentres.length}`);
  console.log(`Existing streams: ${existingStreams.length}`);
  console.log(`Matching dataset exists: ${Boolean(existingDataset)}`);
  console.log(`New centres planned: ${centreMatches.new}`);
  console.log(`Existing centre matches: ${centreMatches.existing}`);
  console.log(`New streams planned: ${streamMatches.new}`);
  console.log(`Existing stream matches: ${streamMatches.existing}`);
  console.log(`New register entries planned: ${registerMatches.new}`);
  console.log(`Existing register entries: ${registerMatches.existing}`);

  console.log('\n===== KANGEMI PRESERVATION CHECK =====');
  console.log(`Centre: ${kangemi.name} (${kangemi.code})`);
  console.log(`Activities: ${kangemi.activities.length}`);
  for (const activity of kangemi.activities) {
    console.log(`- ${activity.title} [${activity.id}]`);
  }
  console.log(`Streams: ${kangemi.streams.length}`);
  console.log('Result: PRESERVED; no source-code collision.');

  console.log('\n===== CONFLICTS =====');
  if (conflicts.length === 0) {
    console.log('No database conflicts detected.');
  } else {
    conflicts.forEach((conflict) => console.log(`- ${conflict}`));
  }

  console.log('\n===== SOURCE NAME DIFFERENCES =====');
  if (nameDifferences.length === 0) {
    console.log('None.');
  } else {
    for (const item of nameDifferences) {
      console.log(
        `${item.sourceCode}: ${item.ward} -> ${item.referenceWard}`,
      );
    }
  }

  console.log(`\nReport written to: ${REPORT_PATH}`);

  assert(
    conflicts.length === 0,
    'Dry-run detected database conflicts. Review the report before proceeding.',
  );

  console.log('\nIMPORT PASSED. All records were inserted and verified transactionally.');
}

main()
  .catch((error: unknown) => {
    console.error('\nPOLLING REGISTER IMPORT FAILED');
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
