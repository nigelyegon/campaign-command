import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

type Correction = {
  level: string;
  countyCode: string;
  constituencyCode: string;
  wardName: string;
  sourceCode: string;
  correctedCode: string;
  reason: string;
  verificationSources: string[];
};

type AdministrativeUnit = {
  code: string;
  officialCode?: string;
  name: string;
  countyCode?: string;
  constituencyCode?: string;
};

const root = process.cwd();
const sourceDir = path.join(root, 'prisma/seed-data/source');
const outputDir = path.join(root, 'prisma/seed-data/parsed');

const pdfPath = path.join(sourceDir, 'iebc-gazette-4491.pdf');
const textPath = path.join(sourceDir, 'iebc-gazette-4491.txt');
const correctionsPath = path.join(sourceDir, 'known-corrections.json');
const outputPath = path.join(outputDir, 'administrative-units.json');

function fail(message: string): never {
  throw new Error(message);
}

function sha256(filePath: string): string {
  return crypto
    .createHash('sha256')
    .update(fs.readFileSync(filePath))
    .digest('hex');
}

function normaliseName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function addUnique(
  collection: Map<string, AdministrativeUnit>,
  key: string,
  record: AdministrativeUnit,
  level: string,
): void {
  const existing = collection.get(key);

  if (!existing) {
    collection.set(key, record);
    return;
  }

  if (
    existing.name !== record.name ||
    existing.countyCode !== record.countyCode ||
    existing.constituencyCode !== record.constituencyCode
  ) {
    fail(
      `Conflicting ${level} code ${key}: ` +
      `${JSON.stringify(existing)} versus ${JSON.stringify(record)}`,
    );
  }
}

function main(): void {
  for (const file of [pdfPath, textPath, correctionsPath]) {
    if (!fs.existsSync(file)) {
      fail(`Required source file not found: ${file}`);
    }
  }

  const manifest = JSON.parse(
    fs.readFileSync(correctionsPath, 'utf8'),
  ) as {
    source: string;
    sourceSha256: string;
    corrections: Correction[];
  };

  const actualPdfHash = sha256(pdfPath);

  if (actualPdfHash !== manifest.sourceSha256) {
    fail(
      `Source PDF checksum mismatch.\n` +
      `Expected: ${manifest.sourceSha256}\n` +
      `Actual:   ${actualPdfHash}`,
    );
  }

  const lines = fs.readFileSync(textPath, 'utf8').split(/\r?\n/);

  const firstSchedule = lines.findIndex((line) =>
    /FIRST SCHEDULE\s*[–-]\s*REGISTRATION CENTRES/i.test(line),
  );

  const secondSchedule = lines.findIndex((line) =>
    /SECOND SCHEDULE\s*[–-]\s*HUDUMA CENTERS/i.test(line),
  );

  if (firstSchedule < 0 || secondSchedule <= firstSchedule) {
    fail('Could not identify the First Schedule boundaries.');
  }

  const counties = new Map<string, AdministrativeUnit>();
  const constituencies = new Map<string, AdministrativeUnit>();
  const wards = new Map<string, AdministrativeUnit>();

  const correctionApplications = new Map<Correction, number>();

  for (const correction of manifest.corrections) {
    if (correction.level !== 'WARD') {
      fail(`Unsupported correction level: ${correction.level}`);
    }

    correctionApplications.set(correction, 0);
  }

  const rowPattern =
    /^\s*(\d{3})\s+(.+?)\s{2,}(\d{3})\s+(.+?)\s{2,}(\d{4})\s+(.+?)\s{2,}(\d{3})\s+(.+?)\s*$/;

  let matchedRows = 0;

  for (let index = firstSchedule + 1; index < secondSchedule; index++) {
    const line = lines[index];
    const match = line.match(rowPattern);

    if (!match) continue;

    const [
      ,
      countyCode,
      rawCountyName,
      constituencyCode,
      rawConstituencyName,
      sourceWardCode,
      rawWardName,
    ] = match;

    matchedRows++;

    const countyName = normaliseName(rawCountyName);
    const constituencyName = normaliseName(rawConstituencyName);
    const wardName = normaliseName(rawWardName);

    let wardCode = sourceWardCode;

    for (const correction of manifest.corrections) {
      const applies =
        correction.level === 'WARD' &&
        correction.countyCode === countyCode &&
        correction.constituencyCode === constituencyCode &&
        correction.wardName === wardName &&
        correction.sourceCode === sourceWardCode;

      if (applies) {
        wardCode = correction.correctedCode;
        correctionApplications.set(
          correction,
          (correctionApplications.get(correction) ?? 0) + 1,
        );
      }
    }

    addUnique(
      counties,
      countyCode,
      {
        code: countyCode,
        name: countyName,
      },
      'county',
    );

    addUnique(
      constituencies,
      constituencyCode,
      {
        code: `${countyCode}-${constituencyCode}`,
        officialCode: constituencyCode,
        name: constituencyName,
        countyCode,
      },
      'constituency',
    );

    addUnique(
      wards,
      wardCode,
      {
        code: `${countyCode}-${constituencyCode}-${wardCode}`,
        officialCode: wardCode,
        name: wardName,
        countyCode,
        constituencyCode,
      },
      'ward',
    );
  }

  if (matchedRows === 0) {
    fail('No registration-centre rows were parsed.');
  }

  for (const [correction, applications] of correctionApplications) {
    if (applications !== 1) {
      fail(
        `Expected correction for ${correction.wardName} ` +
        `to match exactly once, but matched ${applications} times.`,
      );
    }
  }

  const expected = {
    counties: 47,
    constituencies: 290,
    wards: 1450,
  };

  const actual = {
    counties: counties.size,
    constituencies: constituencies.size,
    wards: wards.size,
  };

  console.log('\n===== PARSER VALIDATION =====');
  console.log(`Matched source rows: ${matchedRows}`);
  console.log(`Counties:            ${actual.counties}`);
  console.log(`Constituencies:      ${actual.constituencies}`);
  console.log(`Wards:               ${actual.wards}`);

  if (
    actual.counties !== expected.counties ||
    actual.constituencies !== expected.constituencies ||
    actual.wards !== expected.wards
  ) {
    fail(
      `Administrative totals do not match expected values.\n` +
      `Expected: ${JSON.stringify(expected)}\n` +
      `Actual:   ${JSON.stringify(actual)}`,
    );
  }

  const result = {
    source: {
      name: manifest.source,
      pdf: 'source/iebc-gazette-4491.pdf',
      text: 'source/iebc-gazette-4491.txt',
      sha256: actualPdfHash,
      schedule: 'FIRST SCHEDULE - REGISTRATION CENTRES',
    },
    correctionsApplied: manifest.corrections,
    counts: {
      sourceRowsParsed: matchedRows,
      ...actual,
    },
    counties: [...counties.values()].sort((a, b) =>
      a.code.localeCompare(b.code),
    ),
    constituencies: [...constituencies.values()].sort((a, b) =>
      (a.officialCode ?? '').localeCompare(b.officialCode ?? ''),
    ),
    wards: [...wards.values()].sort((a, b) =>
      (a.officialCode ?? '').localeCompare(b.officialCode ?? ''),
    ),
  };

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);

  console.log('\n<badge color="success">Validation passed</badge>');
  console.log(`Generated: ${outputPath}`);
  console.log('No database connection was opened.');
}

try {
  main();
} catch (error) {
  console.error('\nPARSER FAILED');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
