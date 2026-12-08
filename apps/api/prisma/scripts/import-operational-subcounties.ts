import 'dotenv/config';

import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const ROOT = path.resolve(__dirname, '..');

const GEOJSON_PATH = path.join(
  ROOT,
  'seed-data/boundaries/source/extracted/ken_admin2.geojson',
);

const ARCHIVE_PATH = path.join(
  ROOT,
  'seed-data/boundaries/source/ken_admin_boundaries.geojson.zip',
);

const EXPECTED_ARCHIVE_SHA256 =
  '2da7dfd63d5a81f1e278419d824f39b266563260280123850467ce39f79dcec5';

const PUBLISHER = 'OCHA Field Information Services Section (FISS)';
const SOURCE_NAME = 'HDX COD-AB Kenya Admin 2';
const DATASET_NAME =
  'Kenya Subnational Administrative Boundaries - Operational Sub-counties';
const VERSION = '1';

const COUNTY_SOURCE_NAME = 'HDX COD-AB Kenya Admin 1';

const SOURCE_URL =
  'https://data.humdata.org/dataset/2c0b7571-4bef-4347-9b81-b2174c13f9ef/resource/108034ea-bb5a-408c-8ea4-388bfa9db70b/download/ken_admin_boundaries.geojson.zip';

const LICENCE =
  'Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)';

const REPAIR_ALLOWLIST: Record<
  string,
  { reasonPrefix: string; expectedComponents: number }
> = {
  'KEN.001.001': {
    reasonPrefix: 'Too few points in geometry component',
    expectedComponents: 1,
  },
  'KEN.024.001': {
    reasonPrefix: 'Self-intersection',
    expectedComponents: 2,
  },
};

const MAX_REPAIR_AREA_DELTA_SQM = 0.01;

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
    properties?: {
      name?: string;
    };
  };
  features: GeoFeature[];
};

type ValidatedFeature = {
  sourceFeatureId: string;
  sourceCode: string;
  sourceName: string;
  parentPcode: string;
  parentCountyId: string;
  parentCountyName: string;
  properties: Record<string, unknown>;
  geometryEwkbHex: string;
  coordinateCount: number;
  repair: {
    method: string;
    sourceReason: string;
    repairedComponents: number;
    areaDeltaSqm: number;
  } | null;
};

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message);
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
        Number.isFinite(longitude) && Number.isFinite(latitude),
        `${label}: non-finite coordinate`,
      );

      assert(
        longitude >= -180 && longitude <= 180,
        `${label}: longitude outside valid range`,
      );

      assert(
        latitude >= -90 && latitude <= 90,
        `${label}: latitude outside valid range`,
      );

      points++;
      return;
    }

    assert(node.length > 0, `${label}: empty coordinate array`);

    for (const child of node) walk(child);
  }

  walk(value);
  assert(points > 0, `${label}: no coordinates found`);

  return points;
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');

  console.log('\nCAMPAIGN COMMAND: OPERATIONAL SUB-COUNTY IMPORT');
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}\n`);

  const [geojsonText, archiveBuffer] = await Promise.all([
    readFile(GEOJSON_PATH, 'utf8'),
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
    geojson.features.length === 291,
    `Expected 291 source features, found ${geojson.features.length}.`,
  );

  const kenyaFeatures = geojson.features.filter(
    feature => feature.properties?.adm0_pcode === 'KEN',
  );

  const excludedFeatures = geojson.features.filter(
    feature => feature.properties?.adm0_pcode !== 'KEN',
  );

  assert(
    kenyaFeatures.length === 290,
    `Expected 290 Kenyan features, found ${kenyaFeatures.length}.`,
  );

  assert(
    excludedFeatures.length === 1 &&
      excludedFeatures[0].properties?.adm0_pcode === 'XIT' &&
      excludedFeatures[0].properties?.adm2_pcode === 'XIT',
    'Unexpected non-Kenyan features. Manual review required.',
  );

  // Require the existing county dataset to be complete before importing
  // operational sub-counties that reference its County records.
  const countyDataset = await prisma.geographicDataset.findUnique({
    where: {
      publisher_sourceName_version: {
        publisher: PUBLISHER,
        sourceName: COUNTY_SOURCE_NAME,
        version: VERSION,
      },
    },
    include: {
      boundaries: {
        select: {
          level: true,
          countyId: true,
        },
      },
    },
  });

  assert(countyDataset, 'The imported county dataset was not found.');

  assert(
    countyDataset.checksum === archiveChecksum,
    'County dataset archive checksum does not match.',
  );

  assert(
    countyDataset.importedAt !== null &&
      countyDataset.boundaries.length === 47 &&
      countyDataset.boundaries.every(
        boundary =>
          boundary.level === 'COUNTY' && boundary.countyId !== null,
      ),
    'County dataset is incomplete or contains unexpected boundaries.',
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

  const countyByCode = new Map(
    counties.map(county => [county.code, county]),
  );

  const seenPcodes = new Set<string>();
  const seenSourceIds = new Set<string>();
  const parentCounts = new Map<string, number>();
  const validated: ValidatedFeature[] = [];

  for (const feature of kenyaFeatures) {
    const p = feature.properties;

    const pcode = p.adm2_pcode;
    const sourceId = p.adm2_srcid;
    const name = p.adm2_name;
    const parentPcode = p.adm1_pcode;
    const parentSourceId = p.adm1_srcid;

    assert(
      typeof pcode === 'string' &&
        /^KEN\.\d{3}\.\d{3}$/.test(pcode),
      `Invalid Admin 2 P-code: ${String(pcode)}`,
    );

    assert(
      typeof sourceId === 'string' && /^KE\d{6}$/.test(sourceId),
      `Invalid Admin 2 source ID for ${pcode}.`,
    );

    const parts = pcode.split('.');
    const countyCode = parts[1];

    assert(
      typeof parentPcode === 'string' &&
        parentPcode === `KEN.${countyCode}`,
      `Invalid parent P-code for ${pcode}.`,
    );

    assert(
      parentSourceId === `KE${countyCode}`,
      `Parent P-code/source ID mismatch for ${pcode}.`,
    );

    assert(
      p.adm0_srcid === '137',
      `Unexpected country source ID for ${pcode}.`,
    );

    assert(
      p.level === 2,
      `Unexpected administrative level for ${pcode}.`,
    );

    assert(
      typeof name === 'string' && name.trim().length > 0,
      `Missing source name for ${pcode}.`,
    );

    assert(
      !seenPcodes.has(pcode),
      `Duplicate Admin 2 P-code: ${pcode}.`,
    );

    assert(
      !seenSourceIds.has(sourceId),
      `Duplicate Admin 2 source ID: ${sourceId}.`,
    );

    seenPcodes.add(pcode);
    seenSourceIds.add(sourceId);

    const parentCounty = countyByCode.get(countyCode);

    assert(
      parentCounty,
      `Parent county ${countyCode} for ${pcode} was not found.`,
    );

    assert(
      feature.geometry?.type === 'MultiPolygon',
      `${pcode}: expected MultiPolygon geometry.`,
    );

    const coordinateCount = validateCoordinates(
      feature.geometry.coordinates,
      pcode,
    );

    const sourceGeometryJson = JSON.stringify(feature.geometry);

    const repairRule = REPAIR_ALLOWLIST[pcode];

    const checks = await prisma.$queryRaw<
      Array<{
        sourceType: string;
        sourceSrid: number;
        sourceValid: boolean;
        sourceReason: string;
        sourceEmpty: boolean;
        sourcePointCount: number;
        normalizedType: string;
        normalizedSrid: number;
        normalizedValid: boolean;
        normalizedEmpty: boolean;
        normalizedPointCount: number;
        normalizedComponents: number;
        areaDeltaSqm: number;
        normalizedEwkbHex: string;
        roundTripType: string;
        roundTripSrid: number;
        roundTripValid: boolean;
        roundTripEmpty: boolean;
      }>
    >`
      WITH source AS (
        SELECT ST_SetSRID(
          ST_GeomFromGeoJSON(${sourceGeometryJson}),
          4326
        ) AS geom
      ),
      inspected AS (
        SELECT
          geom,
          ST_IsValid(geom) AS valid,
          ST_IsValidReason(geom) AS reason
        FROM source
      ),
      normalized AS (
        SELECT
          geom AS source_geom,
          valid,
          reason,
          CASE
            WHEN valid THEN ST_Multi(geom)
            ELSE ST_Multi(
              ST_CollectionExtract(ST_MakeValid(geom), 3)
            )
          END AS normalized_geom
        FROM inspected
      )
      SELECT
        ST_GeometryType(source_geom) AS "sourceType",
        ST_SRID(source_geom)::int AS "sourceSrid",
        valid AS "sourceValid",
        reason AS "sourceReason",
        ST_IsEmpty(source_geom) AS "sourceEmpty",
        ST_NPoints(source_geom)::int AS "sourcePointCount",
        ST_GeometryType(normalized_geom) AS "normalizedType",
        ST_SRID(normalized_geom)::int AS "normalizedSrid",
        ST_IsValid(normalized_geom) AS "normalizedValid",
        ST_IsEmpty(normalized_geom) AS "normalizedEmpty",
        ST_NPoints(normalized_geom)::int AS "normalizedPointCount",
        ST_NumGeometries(normalized_geom)::int AS "normalizedComponents",
        ABS(
          ST_Area(source_geom::geography)
          - ST_Area(normalized_geom::geography)
        )::double precision AS "areaDeltaSqm",
        ST_GeometryType(
          ST_GeomFromEWKB(ST_AsEWKB(normalized_geom, 'NDR'))
        ) AS "roundTripType",
        ST_SRID(
          ST_GeomFromEWKB(ST_AsEWKB(normalized_geom, 'NDR'))
        )::int AS "roundTripSrid",
        ST_IsValid(
          ST_GeomFromEWKB(ST_AsEWKB(normalized_geom, 'NDR'))
        ) AS "roundTripValid",
        ST_IsEmpty(
          ST_GeomFromEWKB(ST_AsEWKB(normalized_geom, 'NDR'))
        ) AS "roundTripEmpty",
        encode(
          ST_AsEWKB(normalized_geom, 'NDR'),
          'hex'
        ) AS "normalizedEwkbHex"
      FROM normalized
    `;

    const check = checks[0];

    assert(check, `${pcode}: PostGIS returned no validation result.`);

    assert(
      check.roundTripType === 'ST_MultiPolygon',
      `${pcode}: EWKB round-trip changed the geometry type to ${check.roundTripType}.`,
    );

    assert(
      check.roundTripSrid === 4326,
      `${pcode}: EWKB round-trip changed the SRID to ${check.roundTripSrid}.`,
    );

    assert(
      check.roundTripValid,
      `${pcode}: geometry became invalid after EWKB round-trip.`,
    );

    assert(
      !check.roundTripEmpty,
      `${pcode}: geometry became empty after EWKB round-trip.`,
    );

    assert(
      /^[0-9a-f]+$/i.test(check.normalizedEwkbHex),
      `${pcode}: PostGIS returned invalid EWKB hexadecimal data.`,
    );

    assert(
      check.sourceType === 'ST_MultiPolygon',
      `${pcode}: unexpected source geometry type ${check.sourceType}.`,
    );

    assert(
      check.sourceSrid === 4326,
      `${pcode}: unexpected source SRID.`,
    );

    assert(!check.sourceEmpty, `${pcode}: source geometry is empty.`);

    assert(
      check.sourcePointCount === coordinateCount,
      `${pcode}: GeoJSON/PostGIS coordinate count mismatch.`,
    );

    let repair: ValidatedFeature['repair'] = null;

    if (!check.sourceValid) {
      assert(
        repairRule !== undefined,
        `${pcode}: unapproved invalid source geometry: ${check.sourceReason}`,
      );

      assert(
        check.sourceReason.startsWith(repairRule.reasonPrefix),
        `${pcode}: invalidity reason does not match its approved repair rule: ${check.sourceReason}`,
      );

      assert(
        check.normalizedValid,
        `${pcode}: repaired geometry remains invalid.`,
      );

      assert(
        check.normalizedType === 'ST_MultiPolygon',
        `${pcode}: repair did not produce a MultiPolygon.`,
      );

      assert(
        !check.normalizedEmpty && check.normalizedPointCount > 0,
        `${pcode}: repair produced empty geometry.`,
      );

      assert(
        check.normalizedComponents === repairRule.expectedComponents,
        `${pcode}: unexpected repaired component count. Expected ${repairRule.expectedComponents}, found ${check.normalizedComponents}.`,
      );

      assert(
        Number.isFinite(check.areaDeltaSqm) &&
          check.areaDeltaSqm <= MAX_REPAIR_AREA_DELTA_SQM,
        `${pcode}: repair area difference ${check.areaDeltaSqm} m² exceeds ${MAX_REPAIR_AREA_DELTA_SQM} m².`,
      );

      repair = {
        method: 'PostGIS ST_MakeValid + ST_CollectionExtract(3)',
        sourceReason: check.sourceReason,
        repairedComponents: check.normalizedComponents,
        areaDeltaSqm: check.areaDeltaSqm,
      };
    } else {
      assert(
        check.normalizedValid,
        `${pcode}: normalized source geometry is invalid.`,
      );

      assert(
        check.normalizedType === 'ST_MultiPolygon',
        `${pcode}: normalized geometry is not a MultiPolygon.`,
      );

      assert(
        !check.normalizedEmpty && check.normalizedPointCount > 0,
        `${pcode}: normalized geometry is empty.`,
      );
    }

    const geometryEwkbHex = check.normalizedEwkbHex;

    parentCounts.set(
      countyCode,
      (parentCounts.get(countyCode) ?? 0) + 1,
    );

    validated.push({
      sourceFeatureId: pcode,
      sourceCode: pcode,
      sourceName: name,
      parentPcode,
      parentCountyId: parentCounty.id,
      parentCountyName: parentCounty.name,
      properties: p as Record<string, unknown>,
      geometryEwkbHex,
      coordinateCount,
      repair,
    });
  }

  const repairedFeatures = validated.filter(
    feature => feature.repair !== null,
  );

  const repairedIds = new Set(
    repairedFeatures.map(feature => feature.sourceFeatureId),
  );

  assert(
    repairedFeatures.length === 2 &&
      repairedIds.has('KEN.001.001') &&
      repairedIds.has('KEN.024.001'),
    'Expected exactly the two approved geometry repairs: ' +
      'KEN.001.001 and KEN.024.001.',
  );

  assert(
    validated.length === 290,
    `Expected 290 validated features, found ${validated.length}.`,
  );

  assert(
    parentCounts.size === 47,
    `Expected 47 parent counties, found ${parentCounts.size}.`,
  );

  for (const county of counties) {
    assert(
      parentCounts.has(county.code),
      `County ${county.code} has no Admin 2 features.`,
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
      'Existing Admin 2 dataset has a different archive checksum.',
    );

    if (existingDataset.boundaries.length > 0) {
      const expected = new Map(
        validated.map(feature => [
          feature.sourceFeatureId,
          feature.parentCountyId,
        ]),
      );

      const complete =
        existingDataset.importedAt !== null &&
        existingDataset.boundaries.length === 290 &&
        existingDataset.boundaries.every(
          boundary =>
            boundary.level === 'OPERATIONAL_SUBCOUNTY' &&
            boundary.sourceFeatureId !== null &&
            expected.get(boundary.sourceFeatureId) === boundary.countyId,
        ) &&
        [...expected.keys()].every(id =>
          existingDataset.boundaries.some(
            boundary => boundary.sourceFeatureId === id,
          ),
        );

      assert(
        complete,
        'Existing Admin 2 dataset is partial or conflicting. ' +
          'Manual reconciliation is required.',
      );

      console.log('Dataset already imported completely.');
      console.log('No changes are necessary.');
      return;
    }

    assert(
      existingDataset.importedAt === null,
      'Dataset is marked imported but has no boundaries.',
    );
  }

  const metadata = {
    datasetSlug: 'cod-ab-ken',
    resourceId: '108034ea-bb5a-408c-8ea4-388bfa9db70b',
    attribution:
      'OCHA Field Information Services Section (FISS), based on IEBC source data',
    sourceArchive: 'ken_admin_boundaries.geojson.zip',
    archiveSha256: archiveChecksum,
    sourceCrs: 'urn:ogc:def:crs:OGC:1.3:CRS84',
    storedSrid: 4326,
    administrativeLevel: 'Admin 2 - Operational sub-counties',
    classification: 'OPERATIONAL_SUBCOUNTY',
    sourceFeatureCount: 291,
    importedFeatureCount: 290,
    excludedFeatures: [
      {
        code: 'XIT',
        name: 'Ilemi Triangle',
        reason: 'Outside the Kenya administrative hierarchy.',
      },
    ],
    validFrom: '2019-10-31',
    reviewedDate: '2025-01-28',
    lastSourceGeometryEdit: '2018-07-03',
    sourceNotes:
      'The source describes 290 Admin 2 units. It notes that Admin 1 ' +
      'boundaries were created by dissolving Admin 2 boundaries based on ' +
      'constituency name fields, and documents historical topology and ' +
      'classification limitations.',
    caveats: [
      'This is not an official administrative layer from national authorities.',
      'The dataset was agreed and endorsed for operational use by IMWG in October 2016.',
      'Admin 2 boundaries do not conform to COD-PS.',
      'Names and designations do not imply official UN endorsement or acceptance.',
      'Admin 2 units must not be treated as IEBC constituencies or wards.',
      'The source methodology records historical gaps, overlaps and boundary adjustments.',
    ],
    parentLinkage:
      'Parent counties are linked using the HDX adm1_pcode and adm1_srcid ' +
      'codes against the existing County records. Names are not used as keys.',
    geometryPolicy:
      'Source geometries must be valid MultiPolygons in EPSG:4326, ' +
      'except for the two explicitly approved feature-specific repairs ' +
      'documented below. All other invalid geometries abort the import. ' +
      'Repairs use PostGIS ST_MakeValid and preserve all resulting polygon ' +
      'components. Maximum permitted area difference is 0.01 square metres.',
    geometryRepairs: repairedFeatures.map(feature => ({
      sourceFeatureId: feature.sourceFeatureId,
      sourceName: feature.sourceName,
      ...feature.repair!,
    })),
  };

  const report = {
    mode: apply ? 'APPLY' : 'DRY RUN',
    archiveChecksum,
    sourceFeatureCount: geojson.features.length,
    excludedFeatures: excludedFeatures.map(feature => ({
      code: feature.properties.adm2_pcode,
      name: feature.properties.adm2_name,
      country: feature.properties.adm0_pcode,
    })),
    expectedKenyanFeatures: 290,
    validatedFeatures: validated.length,
    sourceInvalidGeometries: repairedFeatures.length,
    repairedFeatureCount: repairedFeatures.length,
    validGeometries: validated.length,
    invalidGeometries: 0,
    geometryRepairs: repairedFeatures.map(feature => ({
      sourceFeatureId: feature.sourceFeatureId,
      sourceName: feature.sourceName,
      ...feature.repair!,
    })),
    parentCountyCount: parentCounts.size,
    parentDistribution: Object.fromEntries(
      [...parentCounts.entries()].sort((a, b) =>
        a[0].localeCompare(b[0]),
      ),
    ),
    matchedDatabaseCounties: counties.length,
    existingDataset: existingDataset
      ? 'Present, empty and eligible for import'
      : 'Not registered',
    proposedBoundaryRecords: validated.length,
    classification: 'OPERATIONAL_SUBCOUNTY',
    iecbConstituencyLinks: 0,
  };

  console.log('\n===== VALIDATION REPORT =====');
  console.log(JSON.stringify(report, null, 2));

  if (!apply) {
    console.log('\nDRY RUN PASSED. No database records were written.');
    console.log('Run again with --apply to import these boundaries.');
    return;
  }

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
            SELECT ST_GeomFromEWKB(
              decode(${feature.geometryEwkbHex}, 'hex')
            ) AS geom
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
            'OPERATIONAL_SUBCOUNTY'::"GeographicBoundaryLevel",
            ${feature.parentCountyId}::uuid,
            ${feature.sourceFeatureId},
            ${JSON.stringify(feature.properties)}::jsonb,
            ST_Multi(geom)
          FROM source
        `;
      }

      const imported = await tx.geographicBoundary.findMany({
        where: {
          datasetId: dataset.id,
          level: 'OPERATIONAL_SUBCOUNTY',
        },
        select: {
          sourceFeatureId: true,
          countyId: true,
        },
      });

      assert(
        imported.length === 290,
        `Expected 290 imported boundaries, found ${imported.length}.`,
      );

      const expected = new Map(
        validated.map(feature => [
          feature.sourceFeatureId,
          feature.parentCountyId,
        ]),
      );

      for (const boundary of imported) {
        assert(
          boundary.sourceFeatureId !== null &&
            expected.get(boundary.sourceFeatureId) === boundary.countyId,
          `Imported parent linkage mismatch: ${boundary.sourceFeatureId}.`,
        );
      }

      await tx.geographicDataset.update({
        where: { id: dataset.id },
        data: {
          metadata: metadata as Prisma.InputJsonValue,
          importedAt: new Date(),
        },
      });
    },
    {
      maxWait: 10000,
      timeout: 120000,
    },
  );

  console.log('\nIMPORT COMPLETED SUCCESSFULLY.');
  console.log('290 operational sub-county boundaries imported.');
  console.log('No IEBC constituency or ward records were modified.');
}

main()
  .catch(error => {
    console.error('\nOPERATIONAL SUB-COUNTY IMPORT FAILED');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
