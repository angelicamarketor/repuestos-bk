import { Controller, Get, Param, Query } from '@nestjs/common'
import { CatalogService } from '../application/catalog.service'
import { ProductFilterDto } from './dto/product-filter.dto'

@Controller()
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('products')
  getProducts(@Query() filters: ProductFilterDto) {
    return this.catalogService.getProducts(filters)
  }

  @Get('products/:slug')
  getProduct(@Param('slug') slug: string) {
    return this.catalogService.getProductBySlug(slug)
  }

  @Get('categories')
  getCategories() {
    return this.catalogService.getCategories()
  }

  @Get('brands')
  getBrands() {
    return this.catalogService.getBrands()
  }
}
