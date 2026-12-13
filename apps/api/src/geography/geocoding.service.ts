import { Injectable, Logger } from '@nestjs/common';

export type PlaceResult = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  type: string;
  category: string;
  boundingBox?: [number, number, number, number];
};

type NominatimResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type: string;
  class: string;
  boundingbox?: [string, string, string, string];
};

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly cache = new Map<
    string,
    { result: PlaceResult[]; expires: number }
  >();
  private readonly CACHE_TTL_MS = 60 * 60 * 1000;
  private lastRequestAt = 0;

  async search(
    query: string,
    opts: { lat?: number; lng?: number; limit?: number } = {},
  ): Promise<PlaceResult[]> {
    const cacheKey = `${query}|${opts.lat ?? ''}|${opts.lng ?? ''}|${opts.limit ?? 5}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.result;

    const now = Date.now();
    const elapsed = now - this.lastRequestAt;
    if (elapsed < 1000) {
      await new Promise((r) => setTimeout(r, 1000 - elapsed));
    }
    this.lastRequestAt = Date.now();

    const params = new URLSearchParams({
      q: query,
      format: 'json',
      countrycodes: 'ke',
      addressdetails: '0',
      limit: String(opts.limit ?? 5),
      'accept-language': 'en',
    });

    if (opts.lat != null && opts.lng != null) {
      const delta = 0.5;
      params.set(
        'viewbox',
        `${opts.lng - delta},${opts.lat + delta},${opts.lng + delta},${opts.lat - delta}`,
      );
    }

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: {
            'User-Agent': 'CampaignCommand/1.0 (nigelkimutai@gmail.com)',
            Accept: 'application/json',
          },
        },
      );

      if (!res.ok) {
        this.logger.warn(`Nominatim returned ${res.status} for "${query}"`);
        return [];
      }

      const raw = (await res.json()) as NominatimResult[];
      const results: PlaceResult[] = raw.map((r) => ({
        id: r.place_id,
        name: r.display_name,
        lat: parseFloat(r.lat),
        lng: parseFloat(r.lon),
        type: r.type,
        category: r.class,
        boundingBox: r.boundingbox
          ? [
              parseFloat(r.boundingbox[0]),
              parseFloat(r.boundingbox[1]),
              parseFloat(r.boundingbox[2]),
              parseFloat(r.boundingbox[3]),
            ]
          : undefined,
      }));

      this.cache.set(cacheKey, {
        result: results,
        expires: Date.now() + this.CACHE_TTL_MS,
      });

      return results;
    } catch (err) {
      this.logger.error(`Nominatim request failed: ${err}`);
      return [];
    }
  }
}