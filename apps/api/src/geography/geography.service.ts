import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { CreateDatasetDto } from "./dto/create-dataset.dto";
import { GeographyQueryDto } from "./dto/geography-query.dto";

type DatasetMetadataInput = {
  id: string;
  name: string;
  publisher: string;
  sourceName: string;
  sourceUrl: string | null;
  licence: string | null;
  version: string;
  retrievedAt: Date;
  importedAt: Date | null;
  checksum?: string | null;
  publishedAt?: Date | null;
  status?: string | null;
};

type BoundaryRow = {
  id: string;
  level: string;
  sourceFeatureId: string | null;
  properties: unknown;
  geometry: unknown;

  countyId: string | null;
  countyName: string | null;
  countyCode: string | null;
  countyRegisteredVoters: number | null;

  constituencyId: string | null;
  constituencyName: string | null;
  constituencyCode: string | null;
  constituencyOfficialCode: string | null;
  constituencyRegisteredVoters: number | null;

  wardId: string | null;
  wardName: string | null;
  wardCode: string | null;
  wardOfficialCode: string | null;
  wardRegisteredVoters: number | null;

  datasetId: string;
  datasetName: string;
  publisher: string;
  sourceName: string;
  sourceUrl: string | null;
  licence: string | null;
  version: string;
  checksum?: string | null;
  publishedAt?: Date | null;
  retrievedAt: Date;
  importedAt: Date | null;
  datasetStatus?: string | null;
};

@Injectable()
export class GeographyService {
  private readonly historicalConstituencyDataset = {
    publisher: "Kenya Election Data (historical reference)",
    sourceName: "Historical Kenya Constituency Boundaries",
    version: "2012-reference-1",
  };

  private readonly provisionalWardDataset = {
    publisher: "American Red Cross",
    sourceName: "Kenya Wards",
    version: "2019-03-09-provisional-v1",
  };

  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------------------
  // Shared helpers
  // -------------------------------------------------------------------------

  private getHistoricalRegister2022Dataset() {
    return this.prisma.geographicDataset.findUnique({
      where: {
        publisher_sourceName_version: {
          publisher: "VotePulse",
          sourceName: "2022 Polling Station Register",
          version: "2022",
        },
      },
      select: {
        id: true,
        name: true,
        publisher: true,
        sourceName: true,
        version: true,
        importedAt: true,
      },
    });
  }

  private buildCounty(
    id: string | null,
    name: string | null,
    code: string | null,
    registeredVoters: number | null,
  ) {
    return id ? { id, name, code, registeredVoters } : null;
  }

  private buildConstituency(
    id: string | null,
    name: string | null,
    code: string | null,
    officialCode: string | null,
    registeredVoters: number | null,
  ) {
    return id ? { id, name, code, officialCode, registeredVoters } : null;
  }

  private buildWard(
    id: string | null,
    name: string | null,
    code: string | null,
    officialCode: string | null,
    registeredVoters: number | null,
  ) {
    return id ? { id, name, code, officialCode, registeredVoters } : null;
  }

  private buildDatasetMetadata(dataset: DatasetMetadataInput) {
    return {
      id: dataset.id,
      name: dataset.name,
      publisher: dataset.publisher,
      sourceName: dataset.sourceName,
      sourceUrl: dataset.sourceUrl,
      licence: dataset.licence,
      version: dataset.version,

      ...(dataset.checksum !== undefined ? { checksum: dataset.checksum } : {}),

      ...(dataset.publishedAt !== undefined
        ? { publishedAt: dataset.publishedAt }
        : {}),

      ...(dataset.status ? { status: dataset.status } : {}),

      retrievedAt: dataset.retrievedAt,
      importedAt: dataset.importedAt,
    };
  }

  private buildBoundaryFeature(boundary: BoundaryRow) {
    return {
      type: "Feature" as const,
      id: boundary.id,
      geometry: boundary.geometry,
      properties: {
        boundaryId: boundary.id,
        level: boundary.level,
        sourceFeatureId: boundary.sourceFeatureId,

        county: this.buildCounty(
          boundary.countyId,
          boundary.countyName,
          boundary.countyCode,
          boundary.countyRegisteredVoters,
        ),

        constituency: this.buildConstituency(
          boundary.constituencyId,
          boundary.constituencyName,
          boundary.constituencyCode,
          boundary.constituencyOfficialCode,
          boundary.constituencyRegisteredVoters,
        ),

        ward: this.buildWard(
          boundary.wardId,
          boundary.wardName,
          boundary.wardCode,
          boundary.wardOfficialCode,
          boundary.wardRegisteredVoters,
        ),

        sourceProperties: boundary.properties,

        dataset: this.buildDatasetMetadata({
          id: boundary.datasetId,
          name: boundary.datasetName,
          publisher: boundary.publisher,
          sourceName: boundary.sourceName,
          sourceUrl: boundary.sourceUrl,
          licence: boundary.licence,
          version: boundary.version,
          checksum: boundary.checksum,
          publishedAt: boundary.publishedAt,
          retrievedAt: boundary.retrievedAt,
          importedAt: boundary.importedAt,
          status: boundary.datasetStatus,
        }),
      },
    };
  }

  // -------------------------------------------------------------------------
  // Statistics
  // -------------------------------------------------------------------------

  async getStatistics() {
    const [
      counties,
      constituencies,
      wards,
      pollingCentres,
      countyBoundaries,
      operationalSubcounties,
      datasets,
      historicalDataset,
      wardVoters,
    ] = await Promise.all([
      this.prisma.county.count(),
      this.prisma.constituency.count(),
      this.prisma.ward.count(),
      this.prisma.pollingCentre.count(),

      this.prisma.geographicBoundary.count({
        where: { level: "COUNTY" },
      }),

      this.prisma.geographicBoundary.count({
        where: { level: "OPERATIONAL_SUBCOUNTY" },
      }),

      this.prisma.geographicDataset.count({
        where: { importedAt: { not: null } },
      }),

      this.getHistoricalRegister2022Dataset(),

      this.prisma.ward.aggregate({
        _sum: { registeredVoters: true },
        _count: { _all: true },
      }),
    ]);

    let historicalRegister2022 = {
      available: false,
      electionYear: 2022,
      dataset: null as null | typeof historicalDataset,
      pollingCentres: null as number | null,
      pollingStreams: null as number | null,
      registerEntries: null as number | null,
      registeredVoters: null as number | null,
    };

    if (historicalDataset) {
      const [aggregate, centreCount] = await Promise.all([
        this.prisma.pollingRegister.aggregate({
          where: {
            datasetId: historicalDataset.id,
            electionYear: 2022,
          },
          _sum: {
            registeredVoters: true,
          },
          _count: {
            _all: true,
          },
        }),

        this.prisma.$queryRaw<Array<{ total: number }>>`
                    SELECT COUNT(DISTINCT ps."pollingCentreId")::int AS total
                    FROM "PollingRegister" pr
                    INNER JOIN "PollingStream" ps
                        ON ps."id" = pr."pollingStreamId"
                    WHERE pr."datasetId" = ${historicalDataset.id}::uuid
                      AND pr."electionYear" = 2022
                `,
      ]);

      const entries = aggregate._count._all;

      historicalRegister2022 = {
        available: true,
        electionYear: 2022,
        dataset: historicalDataset,
        pollingCentres: centreCount[0]?.total ?? 0,
        pollingStreams: entries,
        registerEntries: entries,
        registeredVoters: aggregate._sum.registeredVoters ?? 0,
      };
    }

    return {
      administrativeUnits: {
        counties,
        constituencies,
        wards,
        pollingCentres,
      },
      boundaries: {
        counties: countyBoundaries,
        operationalSubcounties,
      },
      historicalRegister2022,
      importedDatasets: datasets,
      wardRegisteredVoters: {
        total: wardVoters._sum.registeredVoters ?? 0,
        withData: wardVoters._count._all,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  // -------------------------------------------------------------------------
  // Counties
  // -------------------------------------------------------------------------

  async getCounties() {
    return this.prisma.county.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
      },
    });
  }

  async getCounty(countyId: string) {
    const county = await this.prisma.county.findUnique({
      where: { id: countyId },
      select: {
        id: true,
        code: true,
        name: true,
        _count: {
          select: {
            constituencies: true,
            boundaries: true,
          },
        },
      },
    });

    if (!county) {
      throw new NotFoundException("County not found");
    }

    return county;
  }

  // -------------------------------------------------------------------------
  // Operational subcounty boundaries
  // -------------------------------------------------------------------------

  async getOperationalSubcounties(countyId: string, query: GeographyQueryDto) {
    const county = await this.prisma.county.findUnique({
      where: { id: countyId },
      select: {
        id: true,
        code: true,
        name: true,
      },
    });

    if (!county) {
      throw new NotFoundException("County not found");
    }

    const limit = query.limit ?? 100;
    const offset = query.offset ?? 0;

    const [countResult, boundaries] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: number }>>`
                SELECT COUNT(*)::int AS total
                FROM "GeographicBoundary"
                WHERE "countyId" = ${countyId}::uuid
                  AND "level" = 'OPERATIONAL_SUBCOUNTY'
            `,

      this.prisma.$queryRaw<
        Array<{
          id: string;
          sourceFeatureId: string | null;
          properties: unknown;
          geometry: unknown;
          datasetId: string;
          datasetName: string;
          publisher: string;
          sourceName: string;
          sourceUrl: string | null;
          licence: string | null;
          version: string;
          retrievedAt: Date;
          importedAt: Date | null;
        }>
      >`
                SELECT
                    b."id",
                    b."sourceFeatureId",
                    b."properties",
                    ST_AsGeoJSON(b."geometry")::jsonb AS "geometry",
                    d."id" AS "datasetId",
                    d."name" AS "datasetName",
                    d."publisher",
                    d."sourceName",
                    d."sourceUrl",
                    d."licence",
                    d."version",
                    d."retrievedAt",
                    d."importedAt"
                FROM "GeographicBoundary" b
                INNER JOIN "GeographicDataset" d
                    ON d."id" = b."datasetId"
                WHERE b."countyId" = ${countyId}::uuid
                  AND b."level" = 'OPERATIONAL_SUBCOUNTY'
                ORDER BY b."sourceFeatureId" ASC
                LIMIT ${limit}
                OFFSET ${offset}
            `,
    ]);

    const features = boundaries.map((boundary) => ({
      type: "Feature" as const,
      id: boundary.id,
      geometry: boundary.geometry,
      properties: {
        boundaryId: boundary.id,
        sourceFeatureId: boundary.sourceFeatureId,
        level: "OPERATIONAL_SUBCOUNTY",
        county,
        sourceProperties: boundary.properties,

        dataset: this.buildDatasetMetadata({
          id: boundary.datasetId,
          name: boundary.datasetName,
          publisher: boundary.publisher,
          sourceName: boundary.sourceName,
          sourceUrl: boundary.sourceUrl,
          licence: boundary.licence,
          version: boundary.version,
          retrievedAt: boundary.retrievedAt,
          importedAt: boundary.importedAt,
        }),
      },
    }));

    const total = countResult[0]?.total ?? 0;

    return {
      type: "FeatureCollection" as const,
      features,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + features.length < total,
      },
    };
  }

  // -------------------------------------------------------------------------
  // Map viewport boundaries
  // -------------------------------------------------------------------------

  async getBoundariesInViewport(query: {
    west: number;
    south: number;
    east: number;
    north: number;
    level?: string;
    limit?: number;
    offset?: number;
  }) {
    const { west, south, east, north, level } = query;
    const limit = query.limit ?? 100;
    const offset = query.offset ?? 0;

    if (west >= east) {
      throw new BadRequestException("west must be less than east");
    }

    if (south >= north) {
      throw new BadRequestException("south must be less than north");
    }

    const [countResult, boundaries] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: number }>>`
                SELECT COUNT(*)::int AS total
                FROM "GeographicBoundary" b
                INNER JOIN "GeographicDataset" d
                    ON d."id" = b."datasetId"
                WHERE ST_Intersects(
                    b."geometry",
                    ST_MakeEnvelope(
                        ${west}, ${south}, ${east}, ${north}, 4326
                    )
                )
                AND (
                    ${level ?? null}::text IS NULL
                    OR b."level"::text = ${level ?? null}
                )
                AND (
                    b."level" <> 'WARD'
                    OR (
                        d."publisher" = ${this.provisionalWardDataset.publisher}
                        AND d."sourceName" = ${this.provisionalWardDataset.sourceName}
                        AND d."version" = ${this.provisionalWardDataset.version}
                    )
                )
            `,

      this.prisma.$queryRaw<BoundaryRow[]>`
                SELECT
                    b."id",
                    b."level"::text AS "level",
                    b."sourceFeatureId",
                    b."properties",
                    ST_AsGeoJSON(b."geometry")::jsonb AS "geometry",

                    b."countyId",
                    c."name" AS "countyName",
                    c."code" AS "countyCode",
                    (
                        SELECT COALESCE(SUM(w3."registeredVoters"), 0)::int
                        FROM "Ward" w3
                        INNER JOIN "Constituency" c3
                            ON c3."id" = w3."constituencyId"
                        WHERE c3."countyId" = COALESCE(b."countyId", co."countyId")
                    ) AS "countyRegisteredVoters",

                    b."constituencyId",
                    co."name" AS "constituencyName",
                    co."code" AS "constituencyCode",
                    co."officialCode" AS "constituencyOfficialCode",
                    (
                        SELECT COALESCE(SUM(w2."registeredVoters"), 0)::int
                        FROM "Ward" w2
                        WHERE w2."constituencyId" = b."constituencyId"
                    ) AS "constituencyRegisteredVoters",

                    b."wardId",
                    w."name" AS "wardName",
                    w."code" AS "wardCode",
                    w."officialCode" AS "wardOfficialCode",
                    w."registeredVoters" AS "wardRegisteredVoters",

                    d."id" AS "datasetId",
                    d."name" AS "datasetName",
                    d."publisher",
                    d."sourceName",
                    d."sourceUrl",
                    d."licence",
                    d."version",
                    d."checksum",
                    d."publishedAt",
                    d."retrievedAt",
                    d."importedAt",
                    d."metadata" ->> 'status' AS "datasetStatus"
                FROM "GeographicBoundary" b
                INNER JOIN "GeographicDataset" d
                    ON d."id" = b."datasetId"
                LEFT JOIN "County" c
                    ON c."id" = b."countyId"
                LEFT JOIN "Constituency" co
                    ON co."id" = b."constituencyId"
                LEFT JOIN "Ward" w
                    ON w."id" = b."wardId"
                WHERE ST_Intersects(
                    b."geometry",
                    ST_MakeEnvelope(
                        ${west}, ${south}, ${east}, ${north}, 4326
                    )
                )
                AND (
                    ${level ?? null}::text IS NULL
                    OR b."level"::text = ${level ?? null}
                )
                AND (
                    b."level" <> 'WARD'
                    OR (
                        d."publisher" = ${this.provisionalWardDataset.publisher}
                        AND d."sourceName" = ${this.provisionalWardDataset.sourceName}
                        AND d."version" = ${this.provisionalWardDataset.version}
                    )
                )
                ORDER BY b."level", b."sourceFeatureId"
                LIMIT ${limit}
                OFFSET ${offset}
            `,
    ]);

    const features = boundaries.map((boundary) =>
      this.buildBoundaryFeature(boundary),
    );

    const total = countResult[0]?.total ?? 0;

    return {
      type: "FeatureCollection" as const,
      features,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + features.length < total,
      },
      viewport: { west, south, east, north },
      level: level ?? null,
    };
  }

  // -------------------------------------------------------------------------
  // Constituency boundary lookup
  // -------------------------------------------------------------------------

  async getConstituencyBoundary(constituencyId: string) {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT b."id"
      FROM "GeographicBoundary" b
      INNER JOIN "GeographicDataset" d
        ON d."id" = b."datasetId"
      WHERE b."constituencyId" = ${constituencyId}::uuid
        AND b."level" = 'CONSTITUENCY'
        AND d."publisher" = ${this.historicalConstituencyDataset.publisher}
        AND d."sourceName" = ${this.historicalConstituencyDataset.sourceName}
        AND d."version" = ${this.historicalConstituencyDataset.version}
        AND d."importedAt" IS NOT NULL
      LIMIT 1
    `;

    const boundary = rows[0];

    if (!boundary) {
      throw new NotFoundException(
        "Historical constituency boundary not found",
      );
    }

    return this.getBoundary(boundary.id);
  }

  // -------------------------------------------------------------------------
  // Ward boundary lookup
  // -------------------------------------------------------------------------

  async getWardBoundary(wardId: string) {
    const ward = await this.prisma.ward.findUnique({
      where: { id: wardId },
      select: {
        id: true,
        name: true,
      },
    });

    if (!ward) {
      throw new NotFoundException("Ward not found");
    }

    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT b."id"
      FROM "GeographicBoundary" b
      INNER JOIN "GeographicDataset" d
        ON d."id" = b."datasetId"
      WHERE b."wardId" = ${wardId}::uuid
        AND b."level" = 'WARD'
        AND d."publisher" = ${this.provisionalWardDataset.publisher}
        AND d."sourceName" = ${this.provisionalWardDataset.sourceName}
        AND d."version" = ${this.provisionalWardDataset.version}
        AND d."importedAt" IS NOT NULL
      LIMIT 1
    `;

    const boundary = rows[0];

    if (!boundary) {
      throw new NotFoundException(
        `Ward boundary not found for ${ward.name}`,
      );
    }

    return this.getBoundary(boundary.id);
  }

  // -------------------------------------------------------------------------
  // Single boundary lookup
  // -------------------------------------------------------------------------

  async getBoundary(boundaryId: string) {
    const rows = await this.prisma.$queryRaw<BoundaryRow[]>`
            SELECT
                b."id",
                b."level"::text AS "level",
                b."sourceFeatureId",
                b."properties",
                ST_AsGeoJSON(b."geometry")::jsonb AS "geometry",

                b."countyId",
                c."name" AS "countyName",
                c."code" AS "countyCode",
                (
                    SELECT COALESCE(SUM(w3."registeredVoters"), 0)::int
                    FROM "Ward" w3
                    INNER JOIN "Constituency" c3
                        ON c3."id" = w3."constituencyId"
                    WHERE c3."countyId" = COALESCE(b."countyId", co."countyId")
                ) AS "countyRegisteredVoters",

                b."constituencyId",
                co."name" AS "constituencyName",
                co."code" AS "constituencyCode",
                co."officialCode" AS "constituencyOfficialCode",
                (
                    SELECT COALESCE(SUM(w2."registeredVoters"), 0)::int
                    FROM "Ward" w2
                    WHERE w2."constituencyId" = b."constituencyId"
                ) AS "constituencyRegisteredVoters",

                b."wardId",
                w."name" AS "wardName",
                w."code" AS "wardCode",
                w."officialCode" AS "wardOfficialCode",
                w."registeredVoters" AS "wardRegisteredVoters",

                d."id" AS "datasetId",
                d."name" AS "datasetName",
                d."publisher",
                d."sourceName",
                d."sourceUrl",
                d."licence",
                d."version",
                d."checksum",
                d."publishedAt",
                d."retrievedAt",
                d."importedAt",
                d."metadata" ->> 'status' AS "datasetStatus"
            FROM "GeographicBoundary" b
            INNER JOIN "GeographicDataset" d
                ON d."id" = b."datasetId"
            LEFT JOIN "Constituency" co
                ON co."id" = b."constituencyId"
            LEFT JOIN "County" c
                ON c."id" = COALESCE(b."countyId", co."countyId")
            LEFT JOIN "Ward" w
                ON w."id" = b."wardId"
            WHERE b."id" = ${boundaryId}::uuid
            LIMIT 1
        `;

    const boundary = rows[0];

    if (!boundary) {
      throw new NotFoundException("Geographic boundary not found");
    }

    return this.buildBoundaryFeature(boundary);
  }

  // -------------------------------------------------------------------------
  // Dataset listing and registration
  // -------------------------------------------------------------------------

  async getDatasets(query: GeographyQueryDto) {
    const limit = query.limit ?? 100;
    const offset = query.offset ?? 0;

    const [total, datasets] = await Promise.all([
      this.prisma.geographicDataset.count(),

      this.prisma.geographicDataset.findMany({
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
        select: {
          id: true,
          name: true,
          publisher: true,
          sourceName: true,
          sourceUrl: true,
          licence: true,
          version: true,
          checksum: true,
          publishedAt: true,
          retrievedAt: true,
          importedAt: true,
          createdAt: true,
          metadata: true,
          _count: {
            select: {
              boundaries: true,
            },
          },
        },
      }),
    ]);

    return {
      data: datasets,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + datasets.length < total,
      },
    };
  }

  async registerDataset(dto: CreateDatasetDto) {
    const publisher = dto.publisher.trim();
    const sourceName = dto.sourceName.trim();
    const version = dto.version.trim();

    return this.prisma.geographicDataset.upsert({
      where: {
        publisher_sourceName_version: {
          publisher,
          sourceName,
          version,
        },
      },

      create: {
        name: dto.name.trim(),
        publisher,
        sourceName,
        version,

        ...(dto.sourceUrl ? { sourceUrl: dto.sourceUrl.trim() } : {}),

        ...(dto.licence ? { licence: dto.licence.trim() } : {}),

        ...(dto.publishedAt ? { publishedAt: new Date(dto.publishedAt) } : {}),

        ...(dto.checksum ? { checksum: dto.checksum.trim() } : {}),

        ...(dto.metadata ? { metadata: dto.metadata } : {}),
      },

      update: {},
    });
  }

  // -------------------------------------------------------------------------
  // Constituencies
  // -------------------------------------------------------------------------

  async getConstituencies(countyId: string) {
    return this.prisma.constituency.findMany({
      where: { countyId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        officialCode: true,
        name: true,
      },
    });
  }

  // -------------------------------------------------------------------------
  // Wards
  // -------------------------------------------------------------------------

  async getWard(wardId: string) {
    const ward = await this.prisma.ward.findUnique({
      where: { id: wardId },
      select: {
        id: true,
        code: true,
        name: true,
        registeredVoters: true,
      },
    });

    if (!ward) {
      throw new NotFoundException("Ward not found");
    }

    return ward;
  }

  async getWards(constituencyId: string) {
    return this.prisma.ward.findMany({
      where: { constituencyId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        officialCode: true,
        name: true,
        registeredVoters: true,
      },
    });
  }

  // -------------------------------------------------------------------------
  // Polling centres
  // -------------------------------------------------------------------------

  async getPollingCentres(wardId: string) {
    const dataset = await this.getHistoricalRegister2022Dataset();

    if (!dataset) {
      const centres = await this.prisma.pollingCentre.findMany({
        where: { wardId },
        orderBy: { name: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
        },
      });

      return centres.map((centre) => ({
        id: centre.id,
        code: centre.code,
        name: centre.name,
        historicalRegister2022: null,
      }));
    }

    const centres = await this.prisma.pollingCentre.findMany({
      where: { wardId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        streams: {
          where: {
            registerEntries: {
              some: {
                datasetId: dataset.id,
                electionYear: 2022,
              },
            },
          },
          select: {
            registerEntries: {
              where: {
                datasetId: dataset.id,
                electionYear: 2022,
              },
              select: {
                registeredVoters: true,
              },
            },
          },
        },
      },
    });

    return centres.map((centre) => ({
      id: centre.id,
      code: centre.code,
      name: centre.name,
      historicalRegister2022: {
        streamCount: centre.streams.length,
        registeredVoters: centre.streams.reduce(
          (total, stream) =>
            total +
            stream.registerEntries.reduce(
              (sum, entry) => sum + entry.registeredVoters,
              0,
            ),
          0,
        ),
      },
    }));
  }

  // -------------------------------------------------------------------------
  // Polling streams
  // -------------------------------------------------------------------------

  async getPollingStreams(pollingCentreId: string) {
    const dataset = await this.getHistoricalRegister2022Dataset();

    const streams = await this.prisma.pollingStream.findMany({
      where: { pollingCentreId },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        isActive: true,

        ...(dataset
          ? {
              registerEntries: {
                where: {
                  datasetId: dataset.id,
                  electionYear: 2022,
                },
                select: {
                  registeredVoters: true,
                },
              },
            }
          : {}),
      },
    });

    return streams.map((stream) => {
      const entries = "registerEntries" in stream ? stream.registerEntries : [];

      return {
        id: stream.id,
        code: stream.code,
        name: stream.name,
        isActive: stream.isActive,
        historicalRegister2022:
          entries.length > 0
            ? {
                registeredVoters: entries[0].registeredVoters,
              }
            : null,
      };
    });
  }
}
