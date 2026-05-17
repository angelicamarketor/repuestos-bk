import { Module } from '@nestjs/common'
import { CatalogController } from './interface/catalog.controller'
import { VehiclesController } from './interface/vehicles.controller'
import { CatalogService } from './application/catalog.service'
import { CatalogRepository } from './infrastructure/catalog.repository'
import Redis from 'ioredis'

@Module({
  controllers: [CatalogController, VehiclesController],
  providers: [
    CatalogService,
    CatalogRepository,
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379'),
    },
  ],
})
export class CatalogModule {}
