import 'dotenv/config';

import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ROOT = path.resolve(__dirname, '..');

const GEOJSON_PATH = path.join(
  ROOT,
  'seed-data/boundaries/source/extracted/ken_admin1.geojson',
);

const ADMIN_PATH = path.join(
  ROOT,
  'seed-data/parsed/administrative-units.json',
);

const ARCHIVE_PATH = path.join(
  ROOT,
  'seed-data/boundaries/source/ken_admin_boundaries.geojson.zip',
);

const EXPECTED_ARCHIVE_SHA256 =
  '2da7dfd63d5a81f1e278419d824f39b266563260280123850467ce39f79dcec5';

const PUBLISHER = 'OCHA Field Information Services Section (FISS)';
const SOURCE_NAME = 'HDX COD-AB Kenya Admin 1';
const DATASET_NAME = 'Kenya Subnational Administrative Boundaries - Counties';
const VERSION = '1';

const SOURCE_URL =
  'https://data.humdata.org/dataset/2c0b7571-4bef-4347-9b81-b2174c13f9ef/resource/108034ea-bb5a-408c-8ea4-388bfa9db70b/download/ken_admin_boundaries.geojson.zip';

const LICENCE = 'Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)';

type CountyReference = {
  code: string;
  name: string;
};

type GeoFeature = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
};

type GeoCollection = {
  type: string;
  crs?: {
    type?: string;
    properties?: {
      name?: string;
    };
  };
  features: GeoFeature[];
};

type ValidatedFeature = {
  code: string;
  sourceCode: string;
  sourceFeatureId: string;
  countyId: string;
  countyName: string;
  sourceName: string;
  properties: Record<string, unknown>;
  geometryJson: string;
  geometryRepair: {
    method: string;
    originalValidityReason: string;
    originalPointCount: number;
    repairedPointCount: number;
    areaDifferencePercent: number;
  } | null;
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function normalizeName(value: string): string {
  return value.trim().toLocaleUpperCase('en').replace(/\s+/g, ' ');
}

function validateCoordinates(value: unknown, label: string): number {
  let points = 0;

  function walk(node: unknown): void {
    assert(Array.isArray(node), `${label}: invalid coordinate structure`);

    if (
      node.length >= 2 &&
      typeof node[0] === 'number' &&
      typeof node[1] === 'number'
    ) {
      const longitude = node[0];
      const latitude = node[1];

      assert(
        Number.isFinite(longitude) &&
          Number.isFinite(latitude),
        `${label}: non-finite coordinate`,
      );

      assert(
        longitude >= -180 && longitude <= 180,
        `${label}: longitude outside [-180, 180]`,
      );

      assert(
        latitude >= -90 && latitude <= 90,
        `${label}: latitude outside [-90, 90]`,
      );

      points++;
      return;
    }

    assert(node.length > 0, `${label}: empty coordinate array`);

    for (const child of node) {
      walk(child);
    }
  }

  walk(value);

  assert(points > 0, `${label}: geometry contains no coordinates`);

  return points;
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');

  console.log('\nCAMPAIGN COMMAND: COUNTY BOUNDARY IMPORT');
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}\n`);

  const [
    geojsonText,
    adminText,
    archiveBuffer,
  ] = await Promise.all([
    readFile(GEOJSON_PATH, 'utf8'),
    readFile(ADMIN_PATH, 'utf8'),
    readFile(ARCHIVE_PATH),
  ]);

  const archiveChecksum = createHash('sha256')
    .update(archiveBuffer)
    .digest('hex');

  assert(
    archiveChecksum === EXPECTED_ARCHIVE_SHA256,
    'Source archive checksum does not match the verified archive.',
  );

  const geojson = JSON.parse(geojsonText) as GeoCollection;

  const administrativeData = JSON.parse(adminText) as {
    counties: CountyReference[];
  };

  assert(
    geojson.type === 'FeatureCollection',
    'Source is not a GeoJSON FeatureCollection.',
  );

  assert(
    geojson.crs?.properties?.name ===
      'urn:ogc:def:crs:OGC:1.3:CRS84',
    'Unexpected source CRS. Expected OGC:CRS84.',
  );

  assert(
    administrativeData.counties.length === 47,
    'IEBC reference must contain exactly 47 counties.',
  );

  const referenceByCode = new Map<string, CountyReference>();

  for (const county of administrativeData.counties) {
    assert(
      /^\d{3}$/.test(county.code),
      `Invalid IEBC county code: ${county.code}`,
    );

    assert(
      !referenceByCode.has(county.code),
      `Duplicate IEBC county code: ${county.code}`,
    );

    referenceByCode.set(county.code, county);
  }

  const kenyaFeatures = geojson.features.filter(
    feature => feature.properties?.adm0_pcode === 'KEN',
  );

  assert(
    kenyaFeatures.length === 47,
    `Expected 47 Kenyan county features, found ${kenyaFeatures.length}.`,
  );

  const counties = await prisma.county.findMany({
    select: {
      id: true,
      code: true,
      name: true,
    },
  });

  assert(
    counties.length === 47,
    `Expected 47 database counties, found ${counties.length}.`,
  );

  const databaseByCode = new Map(
    counties.map(county => [county.code, county]),
  );

  const seenCodes = new Set<string>();
  const seenSourceIds = new Set<string>();

  const validated: ValidatedFeature[] = [];

  for (const feature of kenyaFeatures) {
    const properties = feature.properties;

    const pcode = properties.adm1_pcode;
    const sourceId = properties.adm1_srcid;
    const sourceName = properties.adm1_name;

    assert(
      typeof pcode === 'string' && /^KEN\.\d{3}$/.test(pcode),
      `Invalid HDX county pcode: ${String(pcode)}`,
    );

    const code = pcode.split('.')[1];

    assert(
      typeof sourceId === 'string' && /^KE\d{3}$/.test(sourceId),
      `Invalid HDX source ID for ${pcode}`,
    );

    assert(
      sourceId === `KE${code}`,
      `HDX pcode/source ID mismatch for ${pcode}`,
    );

    assert(
      typeof sourceName === 'string' && sourceName.trim().length > 0,
      `Missing source name for ${pcode}`,
    );

    assert(
      properties.level === 1,
      `Unexpected administrative level for ${pcode}`,
    );

    assert(
      !seenCodes.has(code),
      `Duplicate HDX county code: ${code}`,
    );

    assert(
      !seenSourceIds.has(sourceId),
      `Duplicate HDX source ID: ${sourceId}`,
    );

    seenCodes.add(code);
    seenSourceIds.add(sourceId);

    const reference = referenceByCode.get(code);
    const databaseCounty = databaseByCode.get(code);

    assert(reference, `County ${code} is missing from IEBC reference.`);
    assert(databaseCounty, `County ${code} is missing from database.`);

    assert(
      feature.geometry?.type === 'MultiPolygon',
      `${pcode}: expected MultiPolygon geometry.`,
    );

    const coordinateCount = validateCoordinates(
      feature.geometry.coordinates,
      pcode,
    );

    const geometryJson = JSON.stringify(feature.geometry);

    const geometryChecks = await prisma.$queryRaw<
      Array<{
        geometryType: string;
        srid: number;
        valid: boolean;
        validReason: string;
        empty: boolean;
        pointCount: number;
        storedGeometryType: string;
        storedValid: boolean;
        storedEmpty: boolean;
        storedPointCount: number;
        areaDifferencePercent: number;
      }>
    >`
      WITH source AS (
        SELECT ST_SetSRID(
          ST_GeomFromGeoJSON(${geometryJson}),
          4326
        ) AS value
      ),
      normalized AS (
        SELECT
          value,
          CASE
            WHEN ST_IsValid(value) THEN value
            ELSE ST_Multi(
              ST_CollectionExtract(ST_MakeValid(value), 3)
            )
          END AS stored_value
        FROM source
      )
      SELECT
        ST_GeometryType(value) AS "geometryType",
        ST_SRID(value)::int AS srid,
        ST_IsValid(value) AS valid,
        ST_IsValidReason(value) AS "validReason",
        ST_IsEmpty(value) AS empty,
        ST_NPoints(value)::int AS "pointCount",
        ST_GeometryType(stored_value) AS "storedGeometryType",
        ST_IsValid(stored_value) AS "storedValid",
        ST_IsEmpty(stored_value) AS "storedEmpty",
        ST_NPoints(stored_value)::int AS "storedPointCount",
        CASE
          WHEN ST_Area(value) = 0 THEN NULL
          ELSE 100 * ABS(
            ST_Area(stored_value) - ST_Area(value)
          ) / ABS(ST_Area(value))
        END AS "areaDifferencePercent"
      FROM normalized
    `;

    const check = geometryChecks[0];

    assert(check, `${pcode}: PostGIS returned no geometry validation result.`);

    assert(
      check.geometryType === 'ST_MultiPolygon',
      `${pcode}: PostGIS source geometry type is ${check.geometryType}.`,
    );

    assert(check.srid === 4326, `${pcode}: unexpected SRID ${check.srid}.`);

    let geometryRepair: ValidatedFeature['geometryRepair'] = null;

    if (!check.valid) {
      const knownWestPokotIssue =
        pcode === 'KEN.024' &&
        check.validReason ===
          'Self-intersection[34.8292707844203 1.26459351135561]';

      assert(
        knownWestPokotIssue,
        `${pcode}: unapproved invalid source geometry: ${check.validReason}`,
      );

      assert(
        Number.isFinite(check.areaDifferencePercent) &&
          check.areaDifferencePercent <= 0.000001,
        `${pcode}: geometry repair exceeds the approved area-difference threshold.`,
      );

      geometryRepair = {
        method: 'ST_MakeValid + ST_CollectionExtract(3) + ST_Multi',
        originalValidityReason: check.validReason,
        originalPointCount: check.pointCount,
        repairedPointCount: check.storedPointCount,
        areaDifferencePercent: check.areaDifferencePercent,
      };
    } else {
      assert(
        check.pointCount === coordinateCount,
        `${pcode}: coordinate count mismatch between GeoJSON and PostGIS.`,
      );
    }

    assert(
      check.storedGeometryType === 'ST_MultiPolygon',
      `${pcode}: stored geometry type is ${check.storedGeometryType}.`,
    );

    assert(
      check.storedValid,
      `${pcode}: normalized geometry is invalid.`,
    );

    assert(
      !check.storedEmpty,
      `${pcode}: normalized geometry is empty.`,
    );

    validated.push({
      code,
      sourceCode: pcode,
      sourceFeatureId: pcode,
      countyId: databaseCounty.id,
      countyName: databaseCounty.name,
      sourceName,
      properties: properties as Record<string, unknown>,
      geometryJson,
      geometryRepair,
    });
  }

  assert(
    validated.length === 47,
    `Expected 47 validated counties, found ${validated.length}.`,
  );

  for (const code of referenceByCode.keys()) {
    assert(
      seenCodes.has(code),
      `IEBC county ${code} has no corresponding HDX feature.`,
    );
  }

  const existingDataset = await prisma.geographicDataset.findUnique({
    where: {
      publisher_sourceName_version: {
        publisher: PUBLISHER,
        sourceName: SOURCE_NAME,
        version: VERSION,
      },
    },
    include: {
      boundaries: {
        select: {
          level: true,
          sourceFeatureId: true,
          countyId: true,
        },
      },
    },
  });

  if (existingDataset) {
    assert(
      existingDataset.checksum === archiveChecksum,
      'An existing dataset has a different source checksum. Refusing to reuse it.',
    );

    if (existingDataset.boundaries.length > 0) {
      const existingIds = new Set(
        existingDataset.boundaries.map(boundary => boundary.sourceFeatureId),
      );

      const expectedIds = new Set(
        validated.map(feature => feature.sourceFeatureId),
      );

      const complete =
        existingDataset.importedAt !== null &&
        existingDataset.boundaries.length === 47 &&
        existingDataset.boundaries.every(
          boundary =>
            boundary.level === 'COUNTY' &&
            boundary.sourceFeatureId !== null &&
            expectedIds.has(boundary.sourceFeatureId),
        ) &&
        [...expectedIds].every(id => existingIds.has(id));

      assert(
        complete,
        'Existing dataset contains partial or conflicting boundaries. ' +
          'Manual reconciliation is required.',
      );

      console.log('Dataset has already been completely imported.');
      console.log('No changes are necessary.');
      return;
    }

    assert(
      existingDataset.importedAt === null,
      'Dataset is marked imported but has no boundary records.',
    );
  }

  const report = {
    mode: apply ? 'APPLY' : 'DRY RUN',
    archiveChecksum,
    sourceFeatures: geojson.features.length,
    excludedNonKenyanFeatures: geojson.features.length - kenyaFeatures.length,
    expectedCounties: 47,
    validatedCounties: validated.length,
    sourceValidGeometries: validated.filter(
      feature => feature.geometryRepair === null,
    ).length,
    repairedGeometries: validated.filter(
      feature => feature.geometryRepair !== null,
    ).length,
    matchedDatabaseCounties: validated.length,
    existingDataset: existingDataset
      ? 'Present, empty and eligible for import'
      : 'Not registered',
    proposedBoundaryRecords: validated.length,
    countyMatches: validated.map(feature => ({
      code: feature.code,
      databaseName: feature.countyName,
      sourceName: feature.sourceName,
      sourceFeatureId: feature.sourceFeatureId,
      nameMatchesIEBC:
        normalizeName(feature.countyName) ===
        normalizeName(
          referenceByCode.get(feature.code)?.name ?? '',
        ),
      geometryRepaired: feature.geometryRepair !== null,
    })),
  };

  console.log('\n===== VALIDATION REPORT =====');
  console.log(JSON.stringify(report, null, 2));

  if (!apply) {
    console.log('\nDRY RUN PASSED. No database records were written.');
    console.log('Run again with --apply to import these boundaries.');
    return;
  }

  const metadata = {
    datasetSlug: 'cod-ab-ken',
    resourceId: '108034ea-bb5a-408c-8ea4-388bfa9db70b',
    attribution: 'OCHA Field Information Services Section (FISS), based on IEBC source data',
    sourceArchive: 'ken_admin_boundaries.geojson.zip',
    archiveSha256: archiveChecksum,
    sourceCrs: 'urn:ogc:def:crs:OGC:1.3:CRS84',
    storedSrid: 4326,
    administrativeLevel: 'Admin 1 - Counties',
    sourceGeometryVersion: 1,
    geometryValidFrom: '2019-10-31',
    sourceFeatureCount: 48,
    importedFeatureCount: 47,
    excludedFeatures: [
      {
        code: 'XIT',
        name: 'Ilemi Triangle',
        reason: 'Outside the Kenya county administrative hierarchy.',
      },
    ],
    disclaimer:
      'This is an OCHA operational boundary dataset. It is not represented ' +
      'as an official national legal boundary layer. The source documentation ' +
      'notes its operational-use status and limitations.',
    iebcReference: {
      name: 'IEBC Gazette Notice 4491',
      countyCount: 47,
    },
    geometryRepairs: validated
      .filter(feature => feature.geometryRepair !== null)
      .map(feature => ({
        sourceFeatureId: feature.sourceFeatureId,
        countyCode: feature.code,
        countyName: feature.sourceName,
        ...feature.geometryRepair,
      })),
  };

  await prisma.$transaction(
    async tx => {
      const concurrentDataset = await tx.geographicDataset.findUnique({
        where: {
          publisher_sourceName_version: {
            publisher: PUBLISHER,
            sourceName: SOURCE_NAME,
            version: VERSION,
          },
        },
        include: {
          boundaries: {
            select: { id: true },
          },
        },
      });

      assert(
        !concurrentDataset || concurrentDataset.boundaries.length === 0,
        'Dataset changed after validation. Refusing to import.',
      );

      const dataset = concurrentDataset
        ? concurrentDataset
        : await tx.geographicDataset.create({
            data: {
              name: DATASET_NAME,
              publisher: PUBLISHER,
              sourceName: SOURCE_NAME,
              sourceUrl: SOURCE_URL,
              licence: LICENCE,
              version: VERSION,
              checksum: archiveChecksum,
              metadata: metadata as Prisma.InputJsonValue,
              importedAt: null,
            },
          });

      for (const feature of validated) {
        await tx.$executeRaw`
          WITH source AS (
            SELECT ST_SetSRID(
              ST_GeomFromGeoJSON(${feature.geometryJson}),
              4326
            ) AS geom
          ),
          normalized AS (
            SELECT
              CASE
                WHEN ST_IsValid(geom) THEN ST_Multi(geom)
                ELSE ST_Multi(
                  ST_CollectionExtract(ST_MakeValid(geom), 3)
                )
              END AS geom
            FROM source
          )
          INSERT INTO "GeographicBoundary" (
            "id",
            "datasetId",
            "level",
            "countyId",
            "sourceFeatureId",
            "properties",
            "geometry"
          )
          SELECT
            ${randomUUID()}::uuid,
            ${dataset.id}::uuid,
            'COUNTY'::"GeographicBoundaryLevel",
            ${feature.countyId}::uuid,
            ${feature.sourceFeatureId},
            ${JSON.stringify(feature.properties)}::jsonb,
            normalized.geom
          FROM normalized
        `;
      }

      const importedCount = await tx.geographicBoundary.count({
        where: {
          datasetId: dataset.id,
          level: 'COUNTY',
        },
      });

      assert(
        importedCount === 47,
        `Expected 47 imported boundaries, found ${importedCount}.`,
      );

      await tx.geographicDataset.update({
        where: { id: dataset.id },
        data: { importedAt: new Date() },
      });
    },
    {
      maxWait: 10000,
      timeout: 120000,
    },
  );

  console.log('\nIMPORT COMPLETED SUCCESSFULLY.');
  console.log('47 county boundaries imported.');
  console.log('Dataset import timestamp recorded.');
}

main()
  .catch(error => {
    console.error('\nCOUNTY IMPORT FAILED');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
