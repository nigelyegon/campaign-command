import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GeographyController } from './geography.controller';
import { GeographyService } from './geography.service';
import { GeocodingController } from './geocoding.controller';
import { GeocodingService } from './geocoding.service';

@Module({
  imports: [PrismaModule],
  controllers: [
    GeographyController,
    GeocodingController, // ← NEW
  ],
  providers: [
    GeographyService,
    GeocodingService, // ← NEW
  ],
  exports: [GeographyService, GeocodingService],
})
export class GeographyModule {}
