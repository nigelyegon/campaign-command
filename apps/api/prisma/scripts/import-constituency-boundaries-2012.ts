
import 'dotenv/config';

import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SOURCE_PATH =
  '/tmp/campaign-command-boundary-audit/constituencies-2012.geojson';

const EXPECTED_SHA256 =
  '500b631e5ab11108fd93285110f5305f82c46cd7b022c6c6fcb0b7bd4d55fae8';

const PUBLISHER = 'Kenya Election Data (historical reference)';
const SOURCE_NAME = 'Historical Kenya Constituency Boundaries';
const DATASET_NAME =
  'Kenya Historical Constituency Boundaries (2012 Reference)';
const VERSION = '2012-reference-1';

const SOURCE_URL =
  'https://github.com/mikelmaron/kenya-election-data';

const REPORT_DIRECTORY = path.resolve(__dirname, '../reports');

const REPORT_PATH = path.join(
  REPORT_DIRECTORY,
  'constituency-boundaries-2012-import-report.json',
);

const AREA_DIFFERENCE_THRESHOLD = 0.000001;

type SourceProperties = {
  OBJECTID?: number;
  COUNTY_NAM?: string | null;
  CONST_CODE?: number | null;
  CONSTITUEN?: string | null;
  COUNTY_COD?: number | null;
  [key: string]: unknown;
};

type SourceFeature = {
  type: string;
  id?: string | number;
  properties?: SourceProperties;
  geometry?: {
    type: string;
    coordinates: unknown;
  } | null;
};

type NamedConstituencyFeature = SourceFeature & {
  properties: SourceProperties & {
    CONSTITUEN: string;
  };
};

type SourceCollection = {
  type: string;
  features: SourceFeature[];
};

type DatabaseConstituency = {
  id: string;
  code: string;
  officialCode: string | null;
  name: string;
  county: {
    id: string;
    code: string;
    name: string;
  };
};

type GeometryRepair = {
  method: string;
  originalValidityReason: string;
  originalPointCount: number;
  repairedPointCount: number;
  areaDifferencePercent: number;
};

type GeometryRepairReport = {
  officialCode: string;
  sourceFeatureId: string;
  method: string;
  originalValidityReason: string;
  originalPointCount: number;
  repairedPointCount: number;
  areaDifferencePercent: number;
};

type ValidatedFeature = {
  officialCode: string;
  constituencyId: string;
  constituencyCode: string;
  constituencyName: string;
  countyId: string;
  countyCode: string;
  countyName: string;
  sourceFeatureId: string;
  sourceName: string;
  sourceCountyCode: string;
  sourceCountyName: string | null;
  sourceProperties: SourceProperties;
  geometryJson: string;
  geometryRepair: GeometryRepair | null;
};

type PostGisGeometryCheck = {
  sourceType: string;
  srid: number;
  valid: boolean;
  validReason: string;
  empty: boolean;
  sourcePointCount: number;
  storedType: string;
  storedValid: boolean;
  storedEmpty: boolean;
  storedPointCount: number;
  areaDifferencePercent: number | null;
};

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function isNamedConstituencyFeature(
  feature: SourceFeature,
): feature is NamedConstituencyFeature {
  const properties = feature.properties;

  return (
    typeof properties?.CONSTITUEN === 'string' &&
    properties.CONSTITUEN.trim().length > 0 &&
    Number(properties.CONST_CODE) > 0 &&
    Number(properties.COUNTY_COD) > 0
  );
}

function normalizeCode(value: unknown): string {
  const number = Number(value);

  assert(
    Number.isInteger(number) && number > 0,
    `Invalid administrative code: ${String(value)}`,
  );

  return String(number).padStart(3, '0');
}

function normalizeName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLocaleUpperCase('en')
    .replace(/\s+/g, ' ');
}

function validateCoordinates(
  value: unknown,
  label: string,
): number {
  let points = 0;

  function walk(node: unknown): void {
    assert(
      Array.isArray(node),
      `${label}: invalid coordinate structure.`,
    );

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
        `${label}: non-finite coordinate.`,
      );

      assert(
        longitude >= -180 && longitude <= 180,
        `${label}: longitude outside [-180, 180].`,
      );

      assert(
        latitude >= -90 && latitude <= 90,
        `${label}: latitude outside [-90, 90].`,
      );

      points++;
      return;
    }

    assert(
      node.length > 0,
      `${label}: empty coordinate array.`,
    );

    for (const child of node) {
      walk(child);
    }
  }

  walk(value);

  assert(points > 0, `${label}: no coordinates found.`);

  return points;
}

function sourceFeatureId(feature: SourceFeature): string {
  const value = feature.id ?? feature.properties?.OBJECTID;

  assert(
    value !== undefined && value !== null,
    'Source feature has no stable feature identifier.',
  );

  return String(value);
}

function getExcludedFeatureReason(
  feature: SourceFeature,
): string {
  const properties = feature.properties;

  if (
    typeof properties?.CONSTITUEN !== 'string' ||
    properties.CONSTITUEN.trim().length === 0
  ) {
    return 'Missing or empty constituency name.';
  }

  if (!(Number(properties.CONST_CODE) > 0)) {
    return 'Missing or invalid constituency code.';
  }

  if (!(Number(properties.COUNTY_COD) > 0)) {
    return 'Missing or invalid county code.';
  }

  return 'Feature did not satisfy constituency validation.';
}

async function loadAndValidateSource(): Promise<{
  source: SourceCollection;
  checksum: string;
  namedFeatures: NamedConstituencyFeature[];
  excludedFeatures: SourceFeature[];
}> {
  const sourceBuffer = await readFile(SOURCE_PATH);

  const checksum = createHash('sha256')
    .update(sourceBuffer)
    .digest('hex');

  assert(
    checksum === EXPECTED_SHA256,
    'Source checksum mismatch. Refusing to continue.',
  );

  const source = JSON.parse(
    sourceBuffer.toString('utf8'),
  ) as SourceCollection;

  assert(
    source.type === 'FeatureCollection',
    'Source is not a GeoJSON FeatureCollection.',
  );

  assert(
    Array.isArray(source.features),
    'Source has no features array.',
  );

  const namedFeatures =
    source.features.filter(isNamedConstituencyFeature);

  const excludedFeatures =
    source.features.filter(
      feature => !isNamedConstituencyFeature(feature),
    );

  assert(
    namedFeatures.length === 290,
    `Expected 290 named constituency features, found ${namedFeatures.length}.`,
  );

  return {
    source,
    checksum,
    namedFeatures,
    excludedFeatures,
  };
}

async function loadDatabaseConstituencies(): Promise<
  DatabaseConstituency[]
> {
  const records = await prisma.constituency.findMany({
    select: {
      id: true,
      code: true,
      officialCode: true,
      name: true,
      county: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
    },
  });

  assert(
    records.length === 290,
    `Expected 290 database constituencies, found ${records.length}.`,
  );

  return records;
}

function buildDatabaseCodeMap(
  records: DatabaseConstituency[],
): Map<string, DatabaseConstituency> {
  const databaseByOfficialCode =
    new Map<string, DatabaseConstituency>();

  for (const record of records) {
    assert(
      record.officialCode,
      `Missing official code for ${record.name}.`,
    );

    const code = normalizeCode(record.officialCode);

    assert(
      !databaseByOfficialCode.has(code),
      `Duplicate database official code: ${code}.`,
    );

    databaseByOfficialCode.set(code, record);
  }

  return databaseByOfficialCode;
}

async function validateGeometry(
  geometry: NonNullable<SourceFeature['geometry']>,
  geometryJson: string,
  coordinateCount: number,
  label: string,
): Promise<GeometryRepair | null> {
  const checks = await prisma.$queryRaw<
    PostGisGeometryCheck[]
  >`
    WITH source AS (
      SELECT ST_SetSRID(
        ST_GeomFromGeoJSON(${geometryJson}),
        4326
      ) AS geom
    ),
    normalized AS (
      SELECT
        geom,
        CASE
          WHEN ST_IsValid(geom) THEN ST_Multi(geom)
          ELSE ST_Multi(
            ST_CollectionExtract(ST_MakeValid(geom), 3)
          )
        END AS stored_geom
      FROM source
    )
    SELECT
      ST_GeometryType(geom) AS "sourceType",
      ST_SRID(geom)::int AS srid,
      ST_IsValid(geom) AS valid,
      ST_IsValidReason(geom) AS "validReason",
      ST_IsEmpty(geom) AS empty,
      ST_NPoints(geom)::int AS "sourcePointCount",
      ST_GeometryType(stored_geom) AS "storedType",
      ST_IsValid(stored_geom) AS "storedValid",
      ST_IsEmpty(stored_geom) AS "storedEmpty",
      ST_NPoints(stored_geom)::int AS "storedPointCount",
      CASE
        WHEN ST_Area(geom) = 0 THEN NULL
        ELSE
          100 * ABS(
            ST_Area(stored_geom) - ST_Area(geom)
          ) / ABS(ST_Area(geom))
      END AS "areaDifferencePercent"
    FROM normalized
  `;

  const check = checks[0];

  assert(
    check,
    `${label}: PostGIS returned no validation result.`,
  );

  assert(
    check.srid === 4326,
    `${label}: unexpected SRID ${check.srid}.`,
  );

  assert(
    check.sourcePointCount === coordinateCount,
    `${label}: GeoJSON/PostGIS coordinate count mismatch.`,
  );

  assert(
    !check.empty,
    `${label}: source geometry is empty.`,
  );

  assert(
    check.storedType === 'ST_MultiPolygon',
    `${label}: normalized geometry type is ${check.storedType}.`,
  );

  assert(
    check.storedValid,
    `${label}: normalized geometry remains invalid.`,
  );

  assert(
    !check.storedEmpty,
    `${label}: normalized geometry is empty.`,
  );

  if (check.valid) {
    return null;
  }

  assert(
    check.areaDifferencePercent !== null &&
    Number.isFinite(check.areaDifferencePercent) &&
    check.areaDifferencePercent <= AREA_DIFFERENCE_THRESHOLD,
    `${label}: geometry repair exceeds the approved area-difference threshold.`,
  );

  return {
    method:
      'ST_MakeValid + ST_CollectionExtract(3) + ST_Multi',
    originalValidityReason: check.validReason,
    originalPointCount: check.sourcePointCount,
    repairedPointCount: check.storedPointCount,
    areaDifferencePercent: check.areaDifferencePercent,
  };
}

async function validateSourceFeatures(
  namedFeatures: NamedConstituencyFeature[],
  databaseByOfficialCode: Map<
    string,
    DatabaseConstituency
  >,
): Promise<ValidatedFeature[]> {
  const seenCodes = new Set<string>();
  const seenFeatureIds = new Set<string>();

  const validated: ValidatedFeature[] = [];

  for (const feature of namedFeatures) {
    const properties = feature.properties;
    const featureId = sourceFeatureId(feature);
    const label = `Feature ${featureId}`;

    assert(
      !seenFeatureIds.has(featureId),
      `Duplicate source feature ID: ${featureId}.`,
    );

    seenFeatureIds.add(featureId);

    const officialCode = normalizeCode(
      properties.CONST_CODE,
    );

    const sourceCountyCode = normalizeCode(
      properties.COUNTY_COD,
    );

    assert(
      !seenCodes.has(officialCode),
      `Duplicate source constituency code: ${officialCode}.`,
    );

    seenCodes.add(officialCode);

    const current =
      databaseByOfficialCode.get(officialCode);

    assert(
      current,
      `${label}: no current constituency matches official code ${officialCode}.`,
    );

    assert(
      feature.geometry !== null &&
      feature.geometry !== undefined,
      `${label}: missing geometry.`,
    );

    assert(
      ['Polygon', 'MultiPolygon'].includes(
        feature.geometry.type,
      ),
      `${label}: unsupported geometry type ${feature.geometry.type}.`,
    );

    const coordinateCount = validateCoordinates(
      feature.geometry.coordinates,
      label,
    );

    const geometryJson = JSON.stringify(feature.geometry);

    const geometryRepair = await validateGeometry(
      feature.geometry,
      geometryJson,
      coordinateCount,
      label,
    );

    validated.push({
      officialCode,
      constituencyId: current.id,
      constituencyCode: current.code,
      constituencyName: current.name,
      countyId: current.county.id,
      countyCode: current.county.code,
      countyName: current.county.name,
      sourceFeatureId: featureId,
      sourceName: properties.CONSTITUEN.trim(),
      sourceCountyCode,
      sourceCountyName: properties.COUNTY_NAM ?? null,
      sourceProperties: properties,
      geometryJson,
      geometryRepair,
    });
  }

  assert(
    seenCodes.size === 290,
    `Expected 290 unique source codes, found ${seenCodes.size}.`,
  );

  return validated;
}

function validateSourceDatabaseCoverage(
  databaseRecords: DatabaseConstituency[],
  validated: ValidatedFeature[],
): void {
  const seenCodes = new Set(
    validated.map(feature => feature.officialCode),
  );

  const missingSourceCodes = databaseRecords
    .filter(record => {
      return !seenCodes.has(
        normalizeCode(record.officialCode),
      );
    })
    .map(record => ({
      officialCode: record.officialCode,
      name: record.name,
      county: record.county.name,
    }));

  assert(
    missingSourceCodes.length === 0,
    'One or more current constituencies have no historical source feature.',
  );

  assert(
    validated.length === 290,
    `Expected 290 validated features, found ${validated.length}.`,
  );
}

function validateAdministrativeMismatches(
  validated: ValidatedFeature[],
): {
  countyMismatches: ValidatedFeature[];
  nameMismatches: ValidatedFeature[];
} {
  const countyMismatches = validated.filter(
    feature =>
      feature.countyCode !== feature.sourceCountyCode,
  );

  const nameMismatches = validated.filter(
    feature =>
      normalizeName(feature.constituencyName) !==
      normalizeName(feature.sourceName),
  );

  assert(
    countyMismatches.length === 1 &&
    countyMismatches[0].officialCode === '148' &&
    countyMismatches[0].countyCode === '028' &&
    countyMismatches[0].sourceCountyCode === '024',
    'Unexpected county mismatch. Manual review required.',
  );

  const expectedNameMismatches = new Map([
    ['008', 'LUNGA LUNGA'],
    ['222', 'WEBUTE WEST'],
    ['252', 'SUBA'],
    ['251', 'MBITA'],
  ]);

  assert(
    nameMismatches.length === expectedNameMismatches.size,
    'Unexpected number of name mismatches.',
  );

  for (const mismatch of nameMismatches) {
    assert(
      expectedNameMismatches.get(mismatch.officialCode) ===
      mismatch.sourceName,
      `Unexpected source name for code ${mismatch.officialCode}.`,
    );
  }

  return {
    countyMismatches,
    nameMismatches,
  };
}

async function findExistingDataset(checksum: string) {
  const existingDataset =
    await prisma.geographicDataset.findUnique({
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
            id: true,
            level: true,
            constituencyId: true,
            countyId: true,
            sourceFeatureId: true,
            constituency: {
              select: {
                countyId: true,
              },
            },
          },
        },
      },
    });

  if (!existingDataset) {
    return null;
  }

  assert(
    existingDataset.checksum === checksum,
    'Existing dataset checksum differs. Manual reconciliation required.',
  );

  return existingDataset;
}

function verifyExistingDataset(
  existingDataset: NonNullable<
    Awaited<ReturnType<typeof findExistingDataset>>
  >,
  validated: ValidatedFeature[],
): boolean {
  if (existingDataset.boundaries.length === 0) {
    assert(
      existingDataset.importedAt === null,
      'Dataset is marked imported but has no boundary records.',
    );

    return false;
  }

  const expectedByFeatureId = new Map(
    validated.map(feature => [
      feature.sourceFeatureId,
      feature,
    ]),
  );

  const existingIsComplete =
    existingDataset.importedAt !== null &&
    existingDataset.boundaries.length === 290 &&
    existingDataset.boundaries.every(boundary => {
      const expected = boundary.sourceFeatureId
        ? expectedByFeatureId.get(boundary.sourceFeatureId)
        : undefined;

      return (
        boundary.level === 'CONSTITUENCY' &&
        expected !== undefined &&
        boundary.constituencyId === expected.constituencyId &&
        boundary.countyId === null &&
        boundary.constituency?.countyId === expected.countyId
      );
    });

  assert(
    existingIsComplete,
    'Existing dataset is partial or conflicting. Manual reconciliation required.',
  );

  console.log('Dataset has already been completely imported.');
  console.log('All 290 constituency relationships verified.');
  console.log('No changes are necessary.');

  return true;
}

function buildExcludedFeatureReport(
  excludedFeatures: SourceFeature[],
) {
  return excludedFeatures.map(feature => ({
    sourceFeatureId: String(
      feature.id ?? feature.properties?.OBJECTID ?? 'unknown',
    ),
    properties: feature.properties ?? null,
    reason: getExcludedFeatureReason(feature),
  }));
}

function buildImportMetadata(
  checksum: string,
  source: SourceCollection,
  validated: ValidatedFeature[],
  excludedFeatures: SourceFeature[],
  countyMismatches: ValidatedFeature[],
  nameMismatches: ValidatedFeature[],
  geometryRepairs: GeometryRepairReport[],
): Prisma.InputJsonValue {
  return {
    sourceRepository: SOURCE_URL,
    sourceFile: 'data/constituencies.geojson',
    sourceChecksum: checksum,
    sourceGeometryVersion: '2012',
    sourceCrs: 'OGC:CRS84',
    storedSrid: 4326,
    administrativeLevel: 'Constituency',
    sourceFeatureCount: source.features.length,
    importedFeatureCount: validated.length,
    excludedFeatures: excludedFeatures.map(feature => ({
      sourceFeatureId: String(
        feature.id ?? feature.properties?.OBJECTID ?? 'unknown',
      ),
      reason: getExcludedFeatureReason(feature),
    })),
    matchingMethod: 'Official constituency code (CONST_CODE)',
    countyRelationship:
      'Current database constituency county relationship retained.',
    nameDifferences: nameMismatches.map(feature => ({
      officialCode: feature.officialCode,
      currentName: feature.constituencyName,
      sourceName: feature.sourceName,
    })),
    countyDifferences: countyMismatches.map(feature => ({
      officialCode: feature.officialCode,
      currentCountyCode: feature.countyCode,
      currentCountyName: feature.countyName,
      sourceCountyCode: feature.sourceCountyCode,
      sourceCountyName: feature.sourceCountyName,
    })),
    licensingStatus: 'UNVERIFIED',
    licensingNote:
      'No repository licence was identified during source review. ' +
      'Commercial redistribution rights have not been established.',
    disclaimer:
      'Historical 2012 reference geometry. This dataset is not represented ' +
      'as a current authoritative IEBC boundary determination.',
    geometryRepairs,
  };
}

async function importBoundaries(
  validated: ValidatedFeature[],
  checksum: string,
  metadata: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.$transaction(
    async tx => {
      const concurrentDataset =
        await tx.geographicDataset.findUnique({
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
                id: true,
              },
            },
          },
        });

      assert(
        !concurrentDataset ||
        (
          concurrentDataset.checksum === checksum &&
          concurrentDataset.importedAt === null &&
          concurrentDataset.boundaries.length === 0
        ),
        'Dataset changed after validation. Refusing to import.',
      );

      const currentConstituencies =
        await tx.constituency.findMany({
          select: {
            id: true,
            officialCode: true,
            countyId: true,
          },
        });

      assert(
        currentConstituencies.length === 290,
        'Constituency count changed after validation.',
      );

      const currentByCode = new Map(
        currentConstituencies.map(record => [
          normalizeCode(record.officialCode),
          record,
        ]),
      );

      for (const feature of validated) {
        const current = currentByCode.get(
          feature.officialCode,
        );

        assert(
          current &&
          current.id === feature.constituencyId &&
          current.countyId === feature.countyId,
          `Administrative mapping changed for code ${feature.officialCode}.`,
        );
      }

      const dataset = concurrentDataset
        ? concurrentDataset
        : await tx.geographicDataset.create({
          data: {
            name: DATASET_NAME,
            publisher: PUBLISHER,
            sourceName: SOURCE_NAME,
            sourceUrl: SOURCE_URL,
            licence: null,
            version: VERSION,
            checksum,
            metadata,
            importedAt: null,
          },
        });

      for (const feature of validated) {
        const boundaryProperties = {
          source: feature.sourceProperties,
          provenance: {
            sourceRepository: SOURCE_URL,
            sourceFile: 'data/constituencies.geojson',
            sourceFeatureId: feature.sourceFeatureId,
            sourceOfficialCode: feature.officialCode,
            sourceName: feature.sourceName,
            sourceCountyCode: feature.sourceCountyCode,
            sourceCountyName: feature.sourceCountyName,
            matchedDatabaseConstituencyId:
              feature.constituencyId,
            matchedDatabaseConstituencyCode:
              feature.constituencyCode,
            matchedDatabaseConstituencyName:
              feature.constituencyName,
            matchedDatabaseCountyCode: feature.countyCode,
            matchedDatabaseCountyName: feature.countyName,
            matchingMethod: 'officialCode',
            geometryRepair: feature.geometryRepair,
            boundaryVintage: '2012',
            authoritativeStatus: 'HISTORICAL_REFERENCE',
          },
        };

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
            "constituencyId",
            "sourceFeatureId",
            "properties",
            "geometry"
          )
          SELECT
            ${randomUUID()}::uuid,
            ${dataset.id}::uuid,
            'CONSTITUENCY'::"GeographicBoundaryLevel",
            NULL::uuid,
            ${feature.constituencyId}::uuid,
            ${feature.sourceFeatureId},
            ${JSON.stringify(boundaryProperties)}::jsonb,
            normalized.geom
          FROM normalized
        `;
      }

      const importedBoundaries =
        await tx.geographicBoundary.findMany({
          where: {
            datasetId: dataset.id,
            level: 'CONSTITUENCY',
          },
          select: {
            sourceFeatureId: true,
            constituencyId: true,
            countyId: true,
            constituency: {
              select: {
                countyId: true,
              },
            },
          },
        });

      assert(
        importedBoundaries.length === 290,
        `Expected 290 imported boundaries, found ${importedBoundaries.length}.`,
      );

      const importedByFeatureId = new Map(
        importedBoundaries.map(boundary => [
          boundary.sourceFeatureId,
          boundary,
        ]),
      );

      for (const feature of validated) {
        const imported = importedByFeatureId.get(
          feature.sourceFeatureId,
        );

        assert(
          imported,
          `Post-insert verification failed: boundary missing for source feature ${feature.sourceFeatureId}.`,
        );

        assert(
          imported.constituency,
          `Post-insert verification failed: constituency relation missing for source feature ${feature.sourceFeatureId}.`,
        );

        assert(
          imported.constituencyId === feature.constituencyId &&
          imported.countyId === null &&
          imported.constituency.countyId === feature.countyId,
          `Post-insert verification failed for source feature ${feature.sourceFeatureId}.`,
        );
      }

      await tx.geographicDataset.update({
        where: {
          id: dataset.id,
        },
        data: {
          importedAt: new Date(),
        },
      });
    },
    {
      maxWait: 10000,
      timeout: 120000,
    },
  );
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');

  console.log('\nCAMPAIGN COMMAND');
  console.log('2012 CONSTITUENCY BOUNDARY IMPORT');
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}\n`);

  const {
    source,
    checksum,
    namedFeatures,
    excludedFeatures,
  } = await loadAndValidateSource();

  const databaseRecords =
    await loadDatabaseConstituencies();

  const databaseByOfficialCode =
    buildDatabaseCodeMap(databaseRecords);

  const validated = await validateSourceFeatures(
    namedFeatures,
    databaseByOfficialCode,
  );

  validateSourceDatabaseCoverage(
    databaseRecords,
    validated,
  );

  const {
    countyMismatches,
    nameMismatches,
  } = validateAdministrativeMismatches(validated);

  const existingDataset =
    await findExistingDataset(checksum);

  if (existingDataset) {
    const alreadyImported = verifyExistingDataset(
      existingDataset,
      validated,
    );

    if (alreadyImported) {
      return;
    }
  }

  const validCount = validated.filter(
    feature => feature.geometryRepair === null,
  ).length;

  const repairedCount = validated.length - validCount;

  const excludedFeatureReport =
    buildExcludedFeatureReport(excludedFeatures);

  const geometryRepairs: GeometryRepairReport[] =
    validated.flatMap(feature => {
      if (!feature.geometryRepair) {
        return [];
      }

      return [{
        officialCode: feature.officialCode,
        sourceFeatureId: feature.sourceFeatureId,
        ...feature.geometryRepair,
      }];
    });

  const report = {
    generatedAt: new Date().toISOString(),
    mode: apply ? 'APPLY' : 'DRY_RUN',
    source: {
      path: SOURCE_PATH,
      url: SOURCE_URL,
      publisher: PUBLISHER,
      sourceName: SOURCE_NAME,
      version: VERSION,
      checksum,
      featureCount: source.features.length,
      namedConstituencyFeatures: namedFeatures.length,
      excludedUnnamedFeatures: excludedFeatures.length,
    },
    database: {
      constituencyCount: databaseRecords.length,
      existingDataset: existingDataset
        ? 'Present, empty and eligible for import'
        : 'Not registered',
    },
    matching: {
      matchedByOfficialCode: validated.length,
      unmatchedSourceFeatures: 0,
      databaseConstituenciesWithoutSource: 0,
      duplicateSourceCodes: 0,
      countyMismatches: countyMismatches.length,
      nameMismatches: nameMismatches.length,
    },
    geometry: {
      validSourceGeometries: validCount,
      repairedGeometries: repairedCount,
      targetGeometryType: 'MultiPolygon',
      targetSrid: 4326,
    },
    countyMismatchDetails: countyMismatches.map(
      feature => ({
        officialCode: feature.officialCode,
        currentCountyCode: feature.countyCode,
        currentCountyName: feature.countyName,
        sourceCountyCode: feature.sourceCountyCode,
        sourceCountyName: feature.sourceCountyName,
      }),
    ),
    nameMismatchDetails: nameMismatches.map(
      feature => ({
        officialCode: feature.officialCode,
        currentName: feature.constituencyName,
        sourceName: feature.sourceName,
      }),
    ),
    excludedFeatures: excludedFeatureReport,
    geometryRepairs,
    databaseWritesPerformed: false,
  };

  await mkdir(REPORT_DIRECTORY, {
    recursive: true,
  });

  if (!apply) {
    await writeFile(
      REPORT_PATH,
      JSON.stringify(report, null, 2) + '\n',
      'utf8',
    );

    console.log(
      '\n===== CONSTITUENCY IMPORT DRY-RUN REPORT =====',
    );
    console.log(JSON.stringify(report, null, 2));
    console.log(`\nReport saved to: ${REPORT_PATH}`);
    console.log('\nDRY RUN PASSED. No database records were written.');
    console.log('Review the report before running with --apply.');

    return;
  }

  const metadata = buildImportMetadata(
    checksum,
    source,
    validated,
    excludedFeatures,
    countyMismatches,
    nameMismatches,
    geometryRepairs,
  );

  await importBoundaries(
    validated,
    checksum,
    metadata,
  );

  report.databaseWritesPerformed = true;

  await writeFile(
    REPORT_PATH,
    JSON.stringify(report, null, 2) + '\n',
    'utf8',
  );

  console.log('\nIMPORT COMPLETED SUCCESSFULLY.');
  console.log('290 historical constituency boundaries imported.');
  console.log('All constituency and county relationships verified.');
  console.log('Dataset import timestamp recorded.');
  console.log(`Report saved to: ${REPORT_PATH}`);
}

main()
  .catch(error => {
    console.error('\nCONSTITUENCY BOUNDARY IMPORT FAILED');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
