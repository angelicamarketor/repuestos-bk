import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../../prisma/prisma.service'
import { ProductType, Prisma } from '@prisma/client'

export interface ProductFilters {
  page: number
  limit: number
  category?: string
  brand?: string
  vehicleBrand?: string
  vehicleModel?: string
  vehicleYear?: number
  featured?: boolean
  search?: string
  sort?: 'price_asc' | 'price_desc' | 'newest'
  minPrice?: number
  maxPrice?: number
  type?: ProductType
}

const PRODUCT_INCLUDE = {
  category: { select: { id: true, slug: true, name: true, imageUrl: true } },
  brand: { select: { id: true, slug: true, name: true, logoUrl: true } },
  variants: {
    where: { isActive: true },
    include: { stock: true },
    orderBy: { price: 'asc' as const },
  },
  fitments: {
    select: { id: true, brand: true, model: true, yearFrom: true, yearTo: true, notes: true },
  },
} satisfies Prisma.ProductInclude

@Injectable()
export class CatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findProducts(filters: ProductFilters) {
    const {
      page, limit, category, brand, vehicleBrand, vehicleModel,
      vehicleYear, featured, search, sort, minPrice, maxPrice, type,
    } = filters

    const where: Prisma.ProductWhereInput = { isActive: true }

    if (category) where.category = { slug: category }
    if (brand) where.brand = { slug: brand }
    if (featured === true) where.isFeatured = true
    if (search) where.name = { contains: search, mode: 'insensitive' }

    if (vehicleBrand || vehicleModel || vehicleYear) {
      const fitmentWhere: Prisma.VehicleFitmentWhereInput = {}
      if (vehicleBrand) fitmentWhere.brand = { equals: vehicleBrand, mode: 'insensitive' }
      if (vehicleModel) fitmentWhere.model = { equals: vehicleModel, mode: 'insensitive' }
      if (vehicleYear) {
        fitmentWhere.yearFrom = { lte: vehicleYear }
        fitmentWhere.yearTo = { gte: vehicleYear }
      }
      where.fitments = { some: fitmentWhere }
    }

    if (minPrice !== undefined || maxPrice !== undefined || type) {
      const variantWhere: Prisma.ProductVariantWhereInput = { isActive: true }
      if (minPrice !== undefined || maxPrice !== undefined) {
        variantWhere.price = {}
        if (minPrice !== undefined) (variantWhere.price as Prisma.IntFilter).gte = minPrice
        if (maxPrice !== undefined) (variantWhere.price as Prisma.IntFilter).lte = maxPrice
      }
      if (type) variantWhere.productType = type
      where.variants = { some: variantWhere }
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      sort === 'newest' || !sort || (sort !== 'price_asc' && sort !== 'price_desc')
        ? { createdAt: 'desc' }
        : { createdAt: 'desc' }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: PRODUCT_INCLUDE,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ])

    if (sort === 'price_asc' || sort === 'price_desc') {
      data.sort((a, b) => {
        const aPrice = a.variants.length ? Math.min(...a.variants.map((v) => v.price)) : 0
        const bPrice = b.variants.length ? Math.min(...b.variants.map((v) => v.price)) : 0
        return sort === 'price_asc' ? aPrice - bPrice : bPrice - aPrice
      })
    }

    return { data, total }
  }

  async findProductBySlug(slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: PRODUCT_INCLUDE,
    })
  }

  async findCategories() {
    return this.prisma.category.findMany({ orderBy: { sortOrder: 'asc' } })
  }

  async findBrands() {
    return this.prisma.brand.findMany({ orderBy: { name: 'asc' } })
  }

  async findVehicleBrands(): Promise<string[]> {
    const rows = await this.prisma.vehicleFitment.findMany({
      distinct: ['brand'],
      select: { brand: true },
      orderBy: { brand: 'asc' },
    })
    return rows.map((r) => r.brand)
  }

  async findVehicleModels(brand: string): Promise<string[]> {
    const rows = await this.prisma.vehicleFitment.findMany({
      where: { brand: { equals: brand, mode: 'insensitive' } },
      distinct: ['model'],
      select: { model: true },
      orderBy: { model: 'asc' },
    })
    return rows.map((r) => r.model)
  }

  async findVehicleYears(brand: string, model: string): Promise<number[]> {
    const rows = await this.prisma.vehicleFitment.findMany({
      where: {
        brand: { equals: brand, mode: 'insensitive' },
        model: { equals: model, mode: 'insensitive' },
      },
      select: { yearFrom: true, yearTo: true },
    })
    const years = new Set<number>()
    rows.forEach((r) => {
      for (let y = r.yearFrom; y <= r.yearTo; y++) years.add(y)
    })
    return Array.from(years).sort((a, b) => a - b)
  }
}
