import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';

import { PlatformRole } from '@prisma/client';

import { GeographyService } from './geography.service';
import { CreateDatasetDto } from './dto/create-dataset.dto';
import { GeographyQueryDto } from './dto/geography-query.dto';
import { BoundaryQueryDto } from './dto/boundary-query.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlatformRolesGuard } from '../auth/guards/platform-roles.guard';
import { PlatformRoles } from '../auth/decorators/platform-roles.decorator';

@Controller('geography')
@UseGuards(JwtAuthGuard)
export class GeographyController {
    constructor(
        private readonly geographyService: GeographyService,
    ) { }

    // Dataset registration: geography administrators only.
    @Post('datasets')
    @UseGuards(PlatformRolesGuard)
    @PlatformRoles(
        PlatformRole.GEOGRAPHY_ADMIN,
        PlatformRole.SUPER_ADMIN,
    )
    registerDataset(@Body() dto: CreateDatasetDto) {
        return this.geographyService.registerDataset(dto);
    }

    // Dataset catalogue.
    @Get('datasets')
    getDatasets(@Query() query: GeographyQueryDto) {
        return this.geographyService.getDatasets(query);
    }

    // Live geographic reference statistics.
    @Get('statistics')
    getStatistics() {
        return this.geographyService.getStatistics();
    }

    // County reference data.
    @Get('counties')
    getCounties() {
        return this.geographyService.getCounties();
    }

    @Get('counties/:countyId/operational-subcounties')
    getOperationalSubcounties(
        @Param('countyId', ParseUUIDPipe) countyId: string,
        @Query() query: GeographyQueryDto,
    ) {
        return this.geographyService.getOperationalSubcounties(
            countyId,
            query,
        );
    }

    @Get('counties/:countyId/constituencies')
    getConstituencies(
        @Param('countyId', ParseUUIDPipe) countyId: string,
    ) {
        return this.geographyService.getConstituencies(countyId);
    }

    @Get('counties/:countyId')
    getCounty(
        @Param('countyId', ParseUUIDPipe) countyId: string,
    ) {
        return this.geographyService.getCounty(countyId);
    }

    // Spatial viewport query for MapLibre.
    @Get('boundaries')
    getBoundariesInViewport(
        @Query() query: BoundaryQueryDto,
    ) {
        return this.geographyService.getBoundariesInViewport(query);
    }

    // Individual boundary as a GeoJSON Feature.
    @Get('boundaries/:boundaryId')
    getBoundary(
        @Param('boundaryId', ParseUUIDPipe) boundaryId: string,
    ) {
        return this.geographyService.getBoundary(boundaryId);
    }

    @Get('constituencies/:constituencyId/boundary')
    getConstituencyBoundary(
        @Param('constituencyId', ParseUUIDPipe) constituencyId: string,
    ) {
        return this.geographyService.getConstituencyBoundary(
            constituencyId,
        );
    }

    // Existing constituency and ward hierarchy.
    @Get('constituencies/:constituencyId/wards')
    getWards(
        @Param('constituencyId', ParseUUIDPipe) constituencyId: string,
    ) {
        return this.geographyService.getWards(constituencyId);
    }

    @Get('wards/:wardId/polling-centres')
    getPollingCentres(
        @Param('wardId', ParseUUIDPipe) wardId: string,
    ) {
        return this.geographyService.getPollingCentres(wardId);
    }
    @Get('polling-centres/:pollingCentreId/streams')
    getPollingStreams(
        @Param('pollingCentreId', ParseUUIDPipe) pollingCentreId: string,
    ) {
        return this.geographyService.getPollingStreams(pollingCentreId);
    }
    
    @Get('wards/:wardId/boundary')
    getWardBoundary(
        @Param('wardId', ParseUUIDPipe) wardId: string,
    ) {
        return this.geographyService.getWardBoundary(wardId);
    }
}
