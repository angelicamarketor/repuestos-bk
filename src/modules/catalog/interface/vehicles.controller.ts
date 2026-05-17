import { Controller, Get, Query } from '@nestjs/common'
import { CatalogService } from '../application/catalog.service'
import { VehicleModelsQueryDto, VehicleYearsQueryDto } from './dto/vehicle-query.dto'

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('brands')
  getVehicleBrands() {
    return this.catalogService.getVehicleBrands()
  }

  @Get('models')
  getVehicleModels(@Query() query: VehicleModelsQueryDto) {
    return this.catalogService.getVehicleModels(query.brand)
  }

  @Get('years')
  getVehicleYears(@Query() query: VehicleYearsQueryDto) {
    return this.catalogService.getVehicleYears(query.brand, query.model)
  }
}
