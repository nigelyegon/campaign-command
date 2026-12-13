import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GeocodingService } from './geocoding.service';
import { SearchPlaceDto } from './dto/search-place.dto';

@Controller('geography/geocode')
@UseGuards(JwtAuthGuard)
export class GeocodingController {
  constructor(private readonly geocoding: GeocodingService) {}

  @Get('search')
  search(@Query() query: SearchPlaceDto) {
    return this.geocoding.search(query.q, {
      lat: query.lat,
      lng: query.lng,
      limit: query.limit,
    });
  }
}