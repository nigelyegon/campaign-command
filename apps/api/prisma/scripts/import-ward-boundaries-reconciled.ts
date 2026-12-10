import 'dotenv/config';

import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  writeFile,
} from 'node:fs/promises';
import * as path from 'node:path';
import {
  Prisma,
  PrismaClient,
} from '@prisma/client';

const prisma = new PrismaClient();

const ROOT = path.resolve(__dirname, '..');

const SOURCE_ARCHIVE_PATH = path.join(
  ROOT,
  'seed-data/wards/source/kenya_wards.zip',
);

const MATRIX_PATH = path.join(
  ROOT,
  'seed-data/wards/reconciliation/ward-reconciliation-matrix.csv',
);

const GEOJSON_PATH = path.join(
  ROOT,
  'seed-data/wards/reconciliation/geometry-audit/selected-ward-candidates-82.geojson',
);

const REPORT_DIRECTORY = path.join(
  ROOT,
  'seed-data/wards/reconciliation',
);

const REPORT_PATH = path.join(
  REPORT_DIRECTORY,
  'ward-boundary-import-report.json',
);

const EXPECTED_SOURCE_SHA256 =
  '13e0dee1a1c731fbb2eb03f0c28468d202fdc174279a104064f05740cc281206';

const EXPECTED_GEOJSON_SHA256 =
  'b691613b846b508bcbea485f67d3311bc519ea2c82c3e012aecf6f9aefec37b0';

const PUBLISHER = 'American Red Cross';
const SOURCE_NAME = 'Kenya Wards';
const DATASET_NAME = 'Kenya Ward Boundaries (ARC, provisional)';
const VERSION = '2019-03-09-provisional-v1';

const EXPECTED_DATASET_ID =
  '5083fe7a-a249-4bae-a20f-6b2c645b78fb';

const EXPECTED_EXISTING_WARD_BOUNDARIES = 1367;
const EXPECTED_SOURCE_CANDIDATE_COUNT = 82;
const EXPECTED_IMPORT_COUNT = 80;
const EXPECTED_FINAL_WARD_BOUNDARIES = 1447;

const MAX_REPAIR_AREA_DELTA_SQM = 0.01;

const REPAIR_ALLOWLIST: Record<number, string> = {
  1562: 'Ring Self-intersection',
};

// These source candidates remain in the original reconciliation files and
// are validated, but are deliberately excluded from this import.
const MANUAL_REVIEW_EXCLUSIONS = [
  {
    gid: 961,
    wardCode: '035-192-0961',
    wardName: 'KAPSUSER',
    reason: 'KAPSUSER_IDENTITY_REQUIRES_INDEPENDENT_VERIFICATION',
    details:
      'The ward identity has not been independently verified. Its measured edge slivers against five existing wards are not being imported or used as an overlap exception.',
  },
  {
    gid: 2062,
    wardCode: '047-285-1421',
    wardName: 'UPPER SAVANNAH',
    reason: 'UPPER_SAVANNAH_CONSTITUENCY_OVERLAP_REQUIRES_MANUAL_REVIEW',
    details:
      'The assigned constituency overlap is approximately 33.03%, while the best same-county constituency overlap is approximately 66.04%.',
  },
] as const;

const EXCLUDED_SOURCE_GIDS = new Set<number>(
  MANUAL_REVIEW_EXCLUSIONS.map(item => item.gid),
);

type CsvRow = Record<string, string>;

type GeoFeature = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
};

type GeoCollection = {
  type: 'FeatureCollection';
  features: GeoFeature[];
};

type DatabaseWard = {
  id: string;
  code: string;
  name: string;
  constituencyId: string;
  constituency: {
    id: string;
    code: string;
    name: string;
    countyId: string;
    county: {
      id: string;
      code: string;
      name: string;
    };
  };
};

type ValidatedFeature = {
  gid: number;
  wardCode: string;
  wardName: string;
  wardId: string;
  constituencyId: string;
  constituencyCode: string;
  constituencyName: string;
  countyId: string;
  countyCode: string;
  countyName: string;
  status: 'CONFIRMED' | 'PROPOSED';
  notes: string;
  sourceProperties: Record<string, unknown>;
  geometryJson: string;
  geometryEwkbHex: string;
  coordinateCount: number;
  repair: {
    method: string;
    originalValidityReason: string;
    areaDeltaSqm: number;
  } | null;
};

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * Small RFC4180-compatible CSV parser.
 * Handles quoted fields, commas, escaped quotes and newlines.
 */
function parseCsv(input: string): CsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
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

  assert(rows.length >= 2, 'CSV has no data rows.');

  const headers = rows[0].map(value => value.trim());

  assert(
    new Set(headers).size === headers.length,
    'CSV contains duplicate column names.',
  );

  return rows.slice(1)
    .filter(values => values.some(value => value.trim() !== ''))
    .map(values => {
      assert(
        values.length === headers.length,
        'CSV row has a different number of columns from its header.',
      );

      return Object.fromEntries(
        headers.map((header, index) => [
          header,
          values[index].trim(),
        ]),
      );
    });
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
        `${label}: non-finite coordinates.`,
      );

      assert(
        longitude >= -180 && longitude <= 180,
        `${label}: longitude outside valid range.`,
      );

      assert(
        latitude >= -90 && latitude <= 90,
        `${label}: latitude outside valid range.`,
      );

      points++;
      return;
    }

    assert(node.length > 0, `${label}: empty coordinate array.`);

    for (const child of node) {
      walk(child);
    }
  }

  walk(value);

  assert(points > 0, `${label}: no coordinates found.`);

  return points;
}

function normalizeName(value: string): string {
  return value.trim().toLocaleUpperCase('en').replace(/\s+/g, ' ');
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');

  console.log('\nCAMPAIGN COMMAND');
  console.log('RECONCILED WARD BOUNDARY COMPLETION IMPORT');
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}\n`);

  // ------------------------------------------------------------
  // 1. Verify source files and checksums
  // ------------------------------------------------------------

  const [sourceArchiveBuffer, matrixText, geojsonBuffer] =
    await Promise.all([
      readFile(SOURCE_ARCHIVE_PATH),
      readFile(MATRIX_PATH, 'utf8'),
      readFile(GEOJSON_PATH),
    ]);

  const sourceArchiveChecksum = createHash('sha256')
    .update(sourceArchiveBuffer)
    .digest('hex');

  assert(
    sourceArchiveChecksum === EXPECTED_SOURCE_SHA256,
    'Original ward source archive checksum mismatch.',
  );

  const geojsonChecksum = createHash('sha256')
    .update(geojsonBuffer)
    .digest('hex');

  assert(
    geojsonChecksum === EXPECTED_GEOJSON_SHA256,
    'Reconciliation GeoJSON checksum mismatch.',
  );

  const matrix = parseCsv(matrixText);

  const geojson = JSON.parse(
    geojsonBuffer.toString('utf8'),
  ) as GeoCollection;

  assert(
    geojson.type === 'FeatureCollection' &&
      Array.isArray(geojson.features),
    'Invalid reconciliation GeoJSON FeatureCollection.',
  );

  assert(
    geojson.features.length === EXPECTED_SOURCE_CANDIDATE_COUNT,
    `Expected ${EXPECTED_SOURCE_CANDIDATE_COUNT} source GeoJSON features; found ${geojson.features.length}.`,
  );

  const importRows = matrix.filter(
    row =>
      row.status === 'CONFIRMED' ||
      row.status === 'PROPOSED',
  );

  const unresolvedRows = matrix.filter(
    row => row.status === 'UNRESOLVED',
  );

  assert(
    importRows.length === EXPECTED_SOURCE_CANDIDATE_COUNT,
    `Expected ${EXPECTED_SOURCE_CANDIDATE_COUNT} source manifest rows; found ${importRows.length}.`,
  );

  assert(
    unresolvedRows.length === 1 &&
      unresolvedRows[0].database_code === '009-044-0216' &&
      unresolvedRows[0].database_ward === 'SALA' &&
      unresolvedRows[0].source_gid === '',
    'Unexpected unresolved assignment. Manual review required.',
  );

  const matrixByCode = new Map<string, CsvRow>();
  const matrixByGid = new Map<number, CsvRow>();

  for (const row of importRows) {
    assert(
      row.database_code &&
        row.database_ward &&
        row.source_gid &&
        row.source_ward &&
        row.status,
      'Manifest row has missing required values.',
    );

    const gid = Number(row.source_gid);

    assert(
      Number.isInteger(gid) && gid > 0,
      `Invalid source GID: ${row.source_gid}.`,
    );

    assert(
      !matrixByCode.has(row.database_code),
      `Duplicate database Ward code: ${row.database_code}.`,
    );

    assert(
      !matrixByGid.has(gid),
      `Duplicate source GID: ${gid}.`,
    );

    matrixByCode.set(row.database_code, row);
    matrixByGid.set(gid, row);
  }

  const geojsonByCode = new Map<string, GeoFeature>();
  const geojsonByGid = new Map<number, GeoFeature>();

  for (const feature of geojson.features) {
    const p = feature.properties;

    const code = String(p.database_code ?? '');
    const gid = Number(p.gid);

    assert(
      code.length > 0 && Number.isInteger(gid),
      'GeoJSON feature is missing database_code or numeric GID.',
    );

    assert(
      !geojsonByCode.has(code),
      `Duplicate GeoJSON Ward code: ${code}.`,
    );

    assert(
      !geojsonByGid.has(gid),
      `Duplicate GeoJSON GID: ${gid}.`,
    );

    assert(
      matrixByCode.has(code),
      `GeoJSON contains unexpected Ward code ${code}.`,
    );

    assert(
      matrixByGid.has(gid),
      `GeoJSON contains unexpected source GID ${gid}.`,
    );

    const row = matrixByCode.get(code)!;

    assert(
      Number(row.source_gid) === gid,
      `Manifest/GeoJSON GID mismatch for ${code}.`,
    );

    assert(
      row.database_ward === String(p.database_ward ?? ''),
      `Manifest/GeoJSON Ward name mismatch for ${code}.`,
    );

    assert(
      row.status === String(p.matrix_status ?? ''),
      `Manifest/GeoJSON status mismatch for ${code}.`,
    );

    geojsonByCode.set(code, feature);
    geojsonByGid.set(gid, feature);
  }

  assert(
    geojsonByCode.size === EXPECTED_SOURCE_CANDIDATE_COUNT &&
      geojsonByGid.size === EXPECTED_SOURCE_CANDIDATE_COUNT,
    'Manifest and GeoJSON do not contain the same 82 source assignments.',
  );

  assert(
    !matrixByGid.has(212) && !geojsonByGid.has(212),
    'Excluded Mandera GID 212 must not be imported.',
  );

  assert(
    !matrixByGid.has(99) && !geojsonByGid.has(99),
    'Existing Tana River SALA GID 99 must not be imported again.',
  );

  // ------------------------------------------------------------
  // 2. Verify the existing ARC dataset
  // ------------------------------------------------------------

  const dataset = await prisma.geographicDataset.findUnique({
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
          countyId: true,
          constituencyId: true,
          wardId: true,
          sourceFeatureId: true,
        },
      },
    },
  });

  assert(dataset, 'Existing ARC ward dataset was not found.');

  assert(
    dataset.id === EXPECTED_DATASET_ID,
    'ARC dataset ID differs from the previously verified dataset.',
  );

  assert(
    dataset.name === DATASET_NAME &&
      dataset.checksum === sourceArchiveChecksum,
    'ARC dataset identity or source checksum mismatch.',
  );

  assert(
    dataset.importedAt !== null,
    'Existing ARC dataset has no import timestamp.',
  );

  const existingWardBoundaries = dataset.boundaries.filter(
    boundary => boundary.level === 'WARD',
  );

  const existingByWardId = new Map<string, string>();
  const existingBySourceId = new Map<string, string>();

  for (const boundary of existingWardBoundaries) {
    assert(
      boundary.wardId !== null,
      `Existing WARD boundary ${boundary.id} has no Ward link.`,
    );

    assert(
      boundary.sourceFeatureId !== null,
      `Existing WARD boundary ${boundary.id} has no source feature ID.`,
    );

    assert(
      !existingByWardId.has(boundary.wardId),
      `Existing Ward has multiple WARD boundaries: ${boundary.wardId}.`,
    );

    assert(
      !existingBySourceId.has(boundary.sourceFeatureId),
      `Existing source feature ID is duplicated: ${boundary.sourceFeatureId}.`,
    );

    existingByWardId.set(
      boundary.wardId,
      boundary.sourceFeatureId,
    );

    existingBySourceId.set(
      boundary.sourceFeatureId,
      boundary.wardId,
    );
  }

  assert(
    existingWardBoundaries.length ===
      EXPECTED_EXISTING_WARD_BOUNDARIES,
    `Expected ${EXPECTED_EXISTING_WARD_BOUNDARIES} existing WARD boundaries; found ${existingWardBoundaries.length}.`,
  );

  assert(
    existingByWardId.size === EXPECTED_EXISTING_WARD_BOUNDARIES &&
      existingBySourceId.size === EXPECTED_EXISTING_WARD_BOUNDARIES,
    'Existing WARD boundary links or source IDs are not unique.',
  );

  // ------------------------------------------------------------
  // 3. Resolve existing Ward records by database code
  // ------------------------------------------------------------

  const wards = await prisma.ward.findMany({
    select: {
      id: true,
      code: true,
      name: true,
      constituencyId: true,
      constituency: {
        select: {
          id: true,
          code: true,
          name: true,
          countyId: true,
          county: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      },
    },
  });

  const wardByCode = new Map(
    wards.map(ward => [ward.code, ward as DatabaseWard]),
  );

  assert(
    wards.length === 1450,
    `Expected 1,450 Ward records; found ${wards.length}.`,
  );

  const validated: ValidatedFeature[] = [];
  const seenWardIds = new Set<string>();
  const seenGids = new Set<number>();

  // ------------------------------------------------------------
  // 4. Validate assignments and geometry in PostGIS
  // ------------------------------------------------------------

  for (const row of importRows) {
    const code = row.database_code;
    const gid = Number(row.source_gid);
    const feature = geojsonByCode.get(code)!;
    const properties = feature.properties;

    const ward = wardByCode.get(code);

    assert(
      ward,
      `Database Ward ${code} does not exist.`,
    );

    assert(
      normalizeName(ward.name) === normalizeName(row.database_ward),
      `Database Ward name mismatch for ${code}.`,
    );

    assert(
      !seenWardIds.has(ward.id),
      `A Ward record is assigned more than once: ${code}.`,
    );

    assert(
      !seenGids.has(gid),
      `Source GID is assigned more than once: ${gid}.`,
    );

    assert(
      !existingByWardId.has(ward.id),
      `Ward ${code} already has a WARD boundary. Refusing to overwrite it.`,
    );

    assert(
      !existingBySourceId.has(String(gid)),
      `Source GID ${gid} already exists in the ARC dataset.`,
    );

    assert(
      ['Polygon', 'MultiPolygon'].includes(
        String(feature.geometry?.type),
      ),
      `GID ${gid}: unsupported geometry type.`,
    );

    assert(
      feature.geometry !== null,
      `GID ${gid}: missing geometry.`,
    );

    const coordinateCount = validateCoordinates(
      feature.geometry.coordinates,
      `GID ${gid}`,
    );

    const geometryJson = JSON.stringify(feature.geometry);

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
        ewkbHex: string;
        roundTripType: string;
        roundTripSrid: number;
        roundTripValid: boolean;
        roundTripEmpty: boolean;
      }>
    >`
      WITH source AS (
        SELECT ST_SetSRID(
          ST_GeomFromGeoJSON(${geometryJson}),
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
          geom,
          valid,
          reason,
          CASE
            WHEN valid THEN ST_Multi(geom)
            ELSE ST_Multi(
              ST_CollectionExtract(ST_MakeValid(geom), 3)
            )
          END AS stored_geom
        FROM inspected
      ),
      serialized AS (
        SELECT
          *,
          ST_GeomFromEWKB(
            ST_AsEWKB(stored_geom, 'NDR')
          ) AS round_trip
        FROM normalized
      )
      SELECT
        ST_GeometryType(geom) AS "sourceType",
        ST_SRID(geom)::int AS "sourceSrid",
        valid AS "sourceValid",
        reason AS "sourceReason",
        ST_IsEmpty(geom) AS "sourceEmpty",
        ST_NPoints(geom)::int AS "sourcePointCount",
        ST_GeometryType(stored_geom) AS "normalizedType",
        ST_SRID(stored_geom)::int AS "normalizedSrid",
        ST_IsValid(stored_geom) AS "normalizedValid",
        ST_IsEmpty(stored_geom) AS "normalizedEmpty",
        ST_NPoints(stored_geom)::int AS "normalizedPointCount",
        ST_NumGeometries(stored_geom)::int AS "normalizedComponents",
        ABS(
          ST_Area(geom::geography) -
          ST_Area(stored_geom::geography)
        )::double precision AS "areaDeltaSqm",
        encode(
          ST_AsEWKB(stored_geom, 'NDR'),
          'hex'
        ) AS "ewkbHex",
        ST_GeometryType(round_trip) AS "roundTripType",
        ST_SRID(round_trip)::int AS "roundTripSrid",
        ST_IsValid(round_trip) AS "roundTripValid",
        ST_IsEmpty(round_trip) AS "roundTripEmpty"
      FROM serialized
    `;

    const check = checks[0];

    assert(check, `GID ${gid}: PostGIS returned no validation result.`);

    assert(
      check.sourceSrid === 4326 &&
        check.normalizedSrid === 4326 &&
        check.roundTripSrid === 4326,
      `GID ${gid}: unexpected geometry SRID.`,
    );

    assert(
      check.sourcePointCount === coordinateCount,
      `GID ${gid}: coordinate count mismatch.`,
    );

    assert(
      !check.sourceEmpty &&
        !check.normalizedEmpty &&
        !check.roundTripEmpty,
      `GID ${gid}: empty geometry detected.`,
    );

    assert(
      check.normalizedType === 'ST_MultiPolygon' &&
        check.roundTripType === 'ST_MultiPolygon',
      `GID ${gid}: normalized geometry is not a MultiPolygon.`,
    );

    assert(
      check.normalizedValid && check.roundTripValid,
      `GID ${gid}: invalid geometry after normalization or EWKB round-trip.`,
    );

    assert(
      /^[0-9a-f]+$/i.test(check.ewkbHex),
      `GID ${gid}: invalid EWKB hexadecimal data.`,
    );

    let repair: ValidatedFeature['repair'] = null;

    if (!check.sourceValid) {
      const allowedReason = REPAIR_ALLOWLIST[gid];

      assert(
        allowedReason !== undefined,
        `GID ${gid}: invalid source geometry is not allowlisted: ${check.sourceReason}.`,
      );

      assert(
        check.sourceReason.startsWith(allowedReason),
        `GID ${gid}: invalidity reason differs from the approved repair. Actual: "${check.sourceReason}". Expected prefix: "${allowedReason}".`,
      );

      assert(
        Number.isFinite(check.areaDeltaSqm) &&
          check.areaDeltaSqm <= MAX_REPAIR_AREA_DELTA_SQM,
        `GID ${gid}: repair area difference exceeds the approved limit.`,
      );

      repair = {
        method:
          'ST_MakeValid + ST_CollectionExtract(3) + ST_Multi',
        originalValidityReason: check.sourceReason,
        areaDeltaSqm: check.areaDeltaSqm,
      };
    }

    if (gid === 1562) {
      assert(
        repair !== null,
        'GID 1562 was expected to require its documented geometry repair.',
      );
    }

    const expectedStatus = row.status as
      | 'CONFIRMED'
      | 'PROPOSED';

    validated.push({
      gid,
      wardCode: code,
      wardName: ward.name,
      wardId: ward.id,
      constituencyId: ward.constituency.id,
      constituencyCode: ward.constituency.code,
      constituencyName: ward.constituency.name,
      countyId: ward.constituency.county.id,
      countyCode: ward.constituency.county.code,
      countyName: ward.constituency.county.name,
      status: expectedStatus,
      notes: row.notes,
      sourceProperties: properties,
      geometryJson,
      geometryEwkbHex: check.ewkbHex,
      coordinateCount,
      repair,
    });

    seenWardIds.add(ward.id);
    seenGids.add(gid);
  }

  assert(
    validated.length === EXPECTED_SOURCE_CANDIDATE_COUNT,
    'Validated source feature count does not equal 82.',
  );

  assert(
    validated.filter(feature => feature.repair !== null).length === 1,
    'Expected exactly one approved geometry repair.',
  );

  for (const exclusion of MANUAL_REVIEW_EXCLUSIONS) {
    assert(
      validated.some(
        feature =>
          feature.gid === exclusion.gid &&
          feature.wardCode === exclusion.wardCode &&
          feature.wardName.toUpperCase() === exclusion.wardName,
      ),
      `Manual-review exclusion does not match a validated source candidate: GID ${exclusion.gid}.`,
    );
  }

  const importableValidated = validated.filter(
    feature => !EXCLUDED_SOURCE_GIDS.has(feature.gid),
  );

  assert(
    importableValidated.length === EXPECTED_IMPORT_COUNT,
    `Expected ${EXPECTED_IMPORT_COUNT} importable features after exclusions; found ${importableValidated.length}.`,
  );

  assert(
    MANUAL_REVIEW_EXCLUSIONS.length ===
      EXPECTED_SOURCE_CANDIDATE_COUNT - EXPECTED_IMPORT_COUNT,
    'Manual-review exclusion count does not reconcile with the source and import counts.',
  );

  // ------------------------------------------------------------
  // 5. Spatial checks: importable parents, existing boundaries and candidates
  // ------------------------------------------------------------

  const spatialInput = JSON.stringify(
    importableValidated.map(feature => ({
      gid: feature.gid,
      wardCode: feature.wardCode,
      geometry: JSON.parse(feature.geometryJson),
    })),
  );

  const spatialChecks = await prisma.$queryRaw<
    Array<{
      gid: number;
      wardCode: string;
      countyIntersects: boolean;
      constituencyIntersects: boolean;
      assignedConstituencyPercent: number;
      bestConstituencyId: string | null;
      bestConstituencyPercent: number;
    }>
  >`
    WITH input AS (
      SELECT ${spatialInput}::jsonb AS data
    ),
    candidates AS (
      SELECT
        (item->>'gid')::int AS gid,
        item->>'wardCode' AS ward_code,
        ST_Multi(
          ST_CollectionExtract(
            ST_MakeValid(
              ST_SetSRID(
                ST_GeomFromGeoJSON((item->'geometry')::text),
                4326
              )
            ),
            3
          )
        ) AS geom
      FROM input,
           jsonb_array_elements(data) AS item
    ),
    parent_results AS (
      SELECT
        c.gid,
        c.ward_code,
        EXISTS (
          SELECT 1
          FROM "Ward" w
          JOIN "Constituency" co
            ON co.id = w."constituencyId"
          JOIN "GeographicBoundary" cb
            ON cb."countyId" = co."countyId"
           AND cb.level = 'COUNTY'
          WHERE w.code = c.ward_code
            AND cb.geometry && c.geom
            AND ST_Intersects(cb.geometry, c.geom)
        ) AS county_intersects,
        EXISTS (
          SELECT 1
          FROM "Ward" w
          JOIN "GeographicBoundary" cb
            ON cb."constituencyId" = w."constituencyId"
           AND cb.level = 'CONSTITUENCY'
          WHERE w.code = c.ward_code
            AND cb.geometry && c.geom
            AND ST_Intersects(cb.geometry, c.geom)
        ) AS constituency_intersects,
        (
          SELECT
            100.0 *
            ST_Area(ST_Intersection(c.geom, cb.geometry)::geography) /
            NULLIF(ST_Area(c.geom::geography), 0)
          FROM "Ward" w
          JOIN "GeographicBoundary" cb
            ON cb."constituencyId" = w."constituencyId"
           AND cb.level = 'CONSTITUENCY'
          WHERE w.code = c.ward_code
            AND cb.geometry && c.geom
            AND ST_Intersects(cb.geometry, c.geom)
          LIMIT 1
        ) AS assigned_percent
      FROM candidates c
    ),
    best_results AS (
      SELECT
        c.gid,
        cb."constituencyId" AS best_constituency_id,
        100.0 *
          ST_Area(ST_Intersection(c.geom, cb.geometry)::geography) /
          NULLIF(ST_Area(c.geom::geography), 0) AS overlap_percent,
        ROW_NUMBER() OVER (
          PARTITION BY c.gid
          ORDER BY
            ST_Area(ST_Intersection(c.geom, cb.geometry)::geography) DESC
        ) AS position
      FROM candidates c
      JOIN "Ward" w
        ON w.code = c.ward_code
      JOIN "Constituency" co
        ON co.id = w."constituencyId"
      JOIN "GeographicBoundary" cb
        ON cb.level = 'CONSTITUENCY'
      JOIN "Constituency" candidate_parent
        ON candidate_parent.id = cb."constituencyId"
       AND candidate_parent."countyId" = co."countyId"
      WHERE cb.geometry && c.geom
        AND ST_Intersects(cb.geometry, c.geom)
    )
    SELECT
      p.gid,
      p.ward_code AS "wardCode",
      p.county_intersects AS "countyIntersects",
      p.constituency_intersects AS "constituencyIntersects",
      COALESCE(p.assigned_percent, 0)::double precision
        AS "assignedConstituencyPercent",
      b.best_constituency_id AS "bestConstituencyId",
      COALESCE(b.overlap_percent, 0)::double precision
        AS "bestConstituencyPercent"
    FROM parent_results p
    LEFT JOIN best_results b
      ON b.gid = p.gid
     AND b.position = 1
    ORDER BY p.gid
  `;

  assert(
    spatialChecks.length === EXPECTED_IMPORT_COUNT,
    `Spatial parent validation did not return all ${EXPECTED_IMPORT_COUNT} importable candidates.`,
  );

  for (const result of spatialChecks) {
    const feature = importableValidated.find(
      item => item.gid === result.gid,
    );

    assert(feature, `Missing importable spatial candidate ${result.gid}.`);

    assert(
      result.countyIntersects,
      `${feature.wardCode}: candidate does not intersect its assigned county.`,
    );

    assert(
      result.constituencyIntersects,
      `${feature.wardCode}: candidate does not intersect its assigned constituency.`,
    );

    assert(
      result.bestConstituencyId === feature.constituencyId,
      `${feature.wardCode}: assigned constituency is not the best same-county spatial match.`,
    );
  }

  const overlapResults = await prisma.$queryRaw<
    Array<{
      kind: string;
      candidateGid: number;
      otherId: string;
      overlapAreaSqm: number;
    }>
  >`
    WITH input AS (
      SELECT ${spatialInput}::jsonb AS data
    ),
    candidates AS (
      SELECT
        (item->>'gid')::int AS gid,
        item->>'wardCode' AS ward_code,
        ST_Multi(
          ST_CollectionExtract(
            ST_MakeValid(
              ST_SetSRID(
                ST_GeomFromGeoJSON((item->'geometry')::text),
                4326
              )
            ),
            3
          )
        ) AS geom
      FROM input,
           jsonb_array_elements(data) AS item
    ),
    candidate_overlaps AS (
      SELECT
        'CANDIDATE_TO_CANDIDATE'::text AS kind,
        a.gid AS candidate_gid,
        b.gid::text AS other_id,
        ST_Area(
          ST_Intersection(a.geom, b.geom)::geography
        ) AS overlap_area
      FROM candidates a
      JOIN candidates b
        ON a.gid < b.gid
       AND a.geom && b.geom
       AND ST_Intersects(a.geom, b.geom)
    ),
    existing_overlaps AS (
      SELECT
        'CANDIDATE_TO_EXISTING'::text AS kind,
        c.gid AS candidate_gid,
        COALESCE(w.code, b."sourceFeatureId", b.id::text) AS other_id,
        ST_Area(
          ST_Intersection(c.geom, b.geometry)::geography
        ) AS overlap_area
      FROM candidates c
      JOIN "GeographicBoundary" b
        ON b.level = 'WARD'
       AND b.geometry && c.geom
       AND ST_Intersects(b.geometry, c.geom)
      LEFT JOIN "Ward" w
        ON w.id = b."wardId"
    )
    SELECT
      kind,
      candidate_gid AS "candidateGid",
      other_id AS "otherId",
      overlap_area::double precision AS "overlapAreaSqm"
    FROM candidate_overlaps
    WHERE overlap_area > 1

    UNION ALL

    SELECT
      kind,
      candidate_gid,
      other_id,
      overlap_area::double precision
    FROM existing_overlaps
    WHERE overlap_area > 1
  `;

  assert(
    overlapResults.length === 0,
    `Unexpected spatial overlap(s) among the 80 importable candidates: ${JSON.stringify(overlapResults)}.`,
  );

  const permittedKapsuserOverlaps: Array<{
    candidateGid: number;
    otherWardCode: string;
    overlapAreaSqm: number;
    maximumAllowedAreaSqm: number;
  }> = [];

  const totalPermittedOverlapSqm = 0;

  // ------------------------------------------------------------
  // 6. Prepare provenance and validation report
  // ------------------------------------------------------------

  const repairFeatures = validated.filter(
    feature => feature.repair !== null,
  );

  const report = {
    generatedAt: new Date().toISOString(),
    mode: apply ? 'APPLY' : 'DRY_RUN',
    source: {
      publisher: PUBLISHER,
      sourceName: SOURCE_NAME,
      datasetName: DATASET_NAME,
      version: VERSION,
      originalArchiveSha256: sourceArchiveChecksum,
      reconciliationGeoJson: path.relative(ROOT, GEOJSON_PATH),
      reconciliationGeoJsonSha256: geojsonChecksum,
      featureCount: geojson.features.length,
    },
    dataset: {
      id: dataset.id,
      importedAt: dataset.importedAt,
      existingWardBoundaries: existingWardBoundaries.length,
      existingDistinctWardLinks: existingByWardId.size,
      existingDistinctSourceIds: existingBySourceId.size,
      otherBoundaryLevels: dataset.boundaries.length -
        existingWardBoundaries.length,
    },
    reconciliation: {
      manifestRows: matrix.length,
      proposed: importRows.filter(row => row.status === 'PROPOSED').length,
      manuallyConfirmed: importRows.filter(row => row.status === 'CONFIRMED').length,
      unresolvedExcluded: unresolvedRows.length,
      validatedSourceAssignments: validated.length,
      importableAssignments: importableValidated.length,
      uniqueSourceWardIds: seenWardIds.size,
      uniqueSourceGids: seenGids.size,
      excludedManderaSala: unresolvedRows[0],
      excludedForManualReview: MANUAL_REVIEW_EXCLUSIONS,
    },
    geometry: {
      sourceFeaturesValidAfterNormalization: validated.length,
      importableFeatures: importableValidated.length,
      repaired: repairFeatures.length,
      repairs: repairFeatures.map(feature => ({
        gid: feature.gid,
        wardCode: feature.wardCode,
        ...feature.repair,
      })),
      targetType: 'MultiPolygon',
      srid: 4326,
      candidateToCandidateOverlapsAbove1m2:
        overlapResults.filter(
          overlap => overlap.kind === 'CANDIDATE_TO_CANDIDATE',
        ).length,
      candidateToExistingOverlapsAbove1m2:
        overlapResults.filter(
          overlap => overlap.kind === 'CANDIDATE_TO_EXISTING',
        ).length,
    },
    parentValidation: spatialChecks.map(result => ({
      gid: result.gid,
      wardCode: result.wardCode,
      countyIntersects: result.countyIntersects,
      constituencyIntersects: result.constituencyIntersects,
      assignedConstituencyOverlapPercent:
        result.assignedConstituencyPercent,
      bestSameCountyConstituencyId: result.bestConstituencyId,
      bestSameCountyOverlapPercent: result.bestConstituencyPercent,
    })),
    proposedWrites: importableValidated.map(feature => ({
      wardCode: feature.wardCode,
      wardName: feature.wardName,
      wardId: feature.wardId,
      sourceFeatureId: String(feature.gid),
      status: feature.status,
      constituency: feature.constituencyName,
      county: feature.countyName,
    })),
    expectedFinalWardBoundaryCount:
      EXPECTED_FINAL_WARD_BOUNDARIES,
    databaseWritesPerformed: false,
  };

  console.log('\n===== WARD IMPORT VALIDATION REPORT =====');
  console.log(JSON.stringify(report, null, 2));

  await mkdir(REPORT_DIRECTORY, { recursive: true });

  if (!apply) {
    await writeFile(
      REPORT_PATH,
      JSON.stringify(report, null, 2) + '\n',
      'utf8',
    );

    console.log('\nDRY RUN PASSED.');
    console.log('No database records were written.');
    console.log(`Report saved to: ${REPORT_PATH}`);
    console.log('\nReview the report before authorizing --apply.');
    return;
  }

  // ------------------------------------------------------------
  // 7. Transaction: recheck everything, insert only 80 boundaries
  // ------------------------------------------------------------

  await prisma.$transaction(
    async tx => {
      const currentDataset =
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
                level: true,
                wardId: true,
                sourceFeatureId: true,
              },
            },
          },
        });

      assert(
        currentDataset &&
          currentDataset.id === EXPECTED_DATASET_ID &&
          currentDataset.checksum === sourceArchiveChecksum &&
          currentDataset.importedAt !== null,
        'ARC dataset changed after validation. Refusing to import.',
      );

      const currentWardBoundaries =
        currentDataset.boundaries.filter(
          boundary => boundary.level === 'WARD',
        );

      assert(
        currentWardBoundaries.length ===
          EXPECTED_EXISTING_WARD_BOUNDARIES,
        'Existing WARD boundary count changed after validation.',
      );

      const currentWardIds = new Set(
        currentWardBoundaries.map(boundary => boundary.wardId),
      );

      const currentSourceIds = new Set(
        currentWardBoundaries.map(boundary => boundary.sourceFeatureId),
      );

      assert(
        currentWardIds.size === EXPECTED_EXISTING_WARD_BOUNDARIES &&
          currentSourceIds.size === EXPECTED_EXISTING_WARD_BOUNDARIES,
        'Existing WARD boundary links changed after validation.',
      );

      const currentWards = await tx.ward.findMany({
        select: {
          id: true,
          code: true,
          constituencyId: true,
        },
      });

      const currentWardByCode = new Map(
        currentWards.map(ward => [ward.code, ward]),
      );

      for (const feature of importableValidated) {
        const current = currentWardByCode.get(feature.wardCode);

        assert(
          current &&
            current.id === feature.wardId &&
            current.constituencyId === feature.constituencyId,
          `Ward or parent mapping changed for ${feature.wardCode}.`,
        );

        assert(
          !currentWardIds.has(feature.wardId),
          `Ward ${feature.wardCode} acquired a boundary after validation.`,
        );

        assert(
          !currentSourceIds.has(String(feature.gid)),
          `Source GID ${feature.gid} was inserted after validation.`,
        );
      }

      for (const feature of importableValidated) {
        const properties = {
          source: feature.sourceProperties,
          provenance: {
            publisher: PUBLISHER,
            sourceName: SOURCE_NAME,
            datasetVersion: VERSION,
            originalArchiveSha256: sourceArchiveChecksum,
            reconciliationGeoJsonSha256: geojsonChecksum,
            sourceFeatureId: String(feature.gid),
            matchedDatabaseWardId: feature.wardId,
            matchedDatabaseWardCode: feature.wardCode,
            matchedDatabaseWardName: feature.wardName,
            matchedConstituencyId: feature.constituencyId,
            matchedConstituencyCode: feature.constituencyCode,
            matchedConstituencyName: feature.constituencyName,
            matchedCountyId: feature.countyId,
            matchedCountyCode: feature.countyCode,
            matchedCountyName: feature.countyName,
            matchingMethod: 'MANUALLY_RECONCILED_DATABASE_WARD_CODE',
            reconciliationStatus: feature.status,
            reconciliationNotes: feature.notes,
            geometryRepair: feature.repair,
            boundaryVintage: VERSION,
            authoritativeStatus: 'PROVISIONAL_SOURCE_WITH_RECONCILED_LINKAGE',
            reviewFlags: [],
          },
        };

        const inserted = await tx.$executeRaw`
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
            "constituencyId",
            "wardId",
            "sourceFeatureId",
            "properties",
            "geometry"
          )
          SELECT
            ${randomUUID()}::uuid,
            ${currentDataset.id}::uuid,
            'WARD'::"GeographicBoundaryLevel",
            NULL::uuid,
            NULL::uuid,
            ${feature.wardId}::uuid,
            ${String(feature.gid)},
            ${JSON.stringify(properties)}::jsonb,
            geom
          FROM source
        `;

        assert(
          inserted === 1,
          `Expected one inserted boundary for ${feature.wardCode}; got ${inserted}.`,
        );
      }

      // Verify every existing and newly inserted WARD boundary.
      const finalBoundaries =
        await tx.geographicBoundary.findMany({
          where: {
            datasetId: currentDataset.id,
            level: 'WARD',
          },
          select: {
            wardId: true,
            sourceFeatureId: true,
          },
        });

      assert(
        finalBoundaries.length === EXPECTED_FINAL_WARD_BOUNDARIES,
        `Expected ${EXPECTED_FINAL_WARD_BOUNDARIES} final WARD boundaries; found ${finalBoundaries.length}.`,
      );

      const finalWardIds = new Set(
        finalBoundaries.map(boundary => boundary.wardId),
      );

      const finalSourceIds = new Set(
        finalBoundaries.map(boundary => boundary.sourceFeatureId),
      );

      assert(
        finalWardIds.size === EXPECTED_FINAL_WARD_BOUNDARIES &&
          finalSourceIds.size === EXPECTED_FINAL_WARD_BOUNDARIES,
        'Final WARD boundary links or source IDs are not unique.',
      );

      for (const feature of importableValidated) {
        assert(
          finalWardIds.has(feature.wardId) &&
            finalSourceIds.has(String(feature.gid)),
          `Post-insert verification failed for ${feature.wardCode}.`,
        );
      }

      // Deliberately do not update GeographicDataset metadata or importedAt.
      // The existing dataset is retained exactly as registered.
    },
    {
      maxWait: 10000,
      timeout: 120000,
    },
  );

  report.databaseWritesPerformed = true;

  await writeFile(
    REPORT_PATH,
    JSON.stringify(report, null, 2) + '\n',
    'utf8',
  );

  console.log('\nWARD BOUNDARY IMPORT COMPLETED.');
  console.log('80 WARD boundaries inserted.');
  console.log('1,447 total WARD boundaries verified.');
  console.log('Existing dataset metadata and operational records were not modified.');
  console.log(`Report saved to: ${REPORT_PATH}`);
}

main()
  .catch(error => {
    console.error('\nWARD BOUNDARY IMPORT FAILED');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
