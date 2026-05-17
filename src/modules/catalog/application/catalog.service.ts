import { Injectable, NotFoundException, Inject, Logger } from '@nestjs/common'
import { CatalogRepository, ProductFilters } from '../infrastructure/catalog.repository'
import type Redis from 'ioredis'

const CACHE_TTL = 3600

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name)

  constructor(
    private readonly repo: CatalogRepository,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  private async cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
    try {
      const hit = await this.redis.get(key)
      if (hit) return JSON.parse(hit) as T
    } catch (err) {
      this.logger.warn(`Redis get failed for key ${key}: ${err}`)
    }
    const result = await fn()
    try {
      await this.redis.setex(key, CACHE_TTL, JSON.stringify(result))
    } catch (err) {
      this.logger.warn(`Redis set failed for key ${key}: ${err}`)
    }
    return result
  }

  async getProducts(filters: ProductFilters) {
    const key = `catalog:products:${JSON.stringify(filters)}`
    return this.cached(key, async () => {
      const { data, total } = await this.repo.findProducts(filters)
      const { page, limit } = filters
      return {
        data: data.map(mapProduct),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    })
  }

  async getProductBySlug(slug: string) {
    const key = `catalog:product:${slug}`
    const result = await this.cached(key, () => this.repo.findProductBySlug(slug))
    if (!result) throw new NotFoundException(`Producto '${slug}' no encontrado`)
    return mapProduct(result)
  }

  async getCategories() {
    return this.cached('catalog:categories', () => this.repo.findCategories())
  }

  async getBrands() {
    return this.cached('catalog:brands', () => this.repo.findBrands())
  }

  async getVehicleBrands() {
    return this.cached('catalog:vehicles:brands', () => this.repo.findVehicleBrands())
  }

  async getVehicleModels(brand: string) {
    const key = `catalog:vehicles:models:${brand.toLowerCase()}`
    return this.cached(key, () => this.repo.findVehicleModels(brand))
  }

  async getVehicleYears(brand: string, model: string) {
    const key = `catalog:vehicles:years:${brand.toLowerCase()}:${model.toLowerCase()}`
    return this.cached(key, () => this.repo.findVehicleYears(brand, model))
  }
}

function mapStock(stock: { quantity: number; reserved: number; lowStock: number } | null) {
  if (!stock) return { quantity: 0, reserved: 0, available: 0, isLow: false }
  const available = Math.max(0, stock.quantity - stock.reserved)
  return { quantity: stock.quantity, reserved: stock.reserved, available, isLow: available <= stock.lowStock }
}

function mapVariant(v: {
  id: string
  name: string
  productType: string
  price: number
  compareAt: number | null
  sku: string
  isActive: boolean
  stock: { quantity: number; reserved: number; lowStock: number } | null
}) {
  return {
    id: v.id,
    name: v.name,
    productType: v.productType,
    price: v.price,
    compareAt: v.compareAt,
    sku: v.sku,
    isActive: v.isActive,
    stock: mapStock(v.stock),
  }
}

function mapProduct(p: {
  id: string
  slug: string
  name: string
  description: string | null
  sku: string
  images: string[]
  specs: unknown
  isActive: boolean
  isFeatured: boolean
  createdAt: Date
  updatedAt: Date
  category: { id: string; slug: string; name: string; imageUrl: string | null }
  brand: { id: string; slug: string; name: string; logoUrl: string | null }
  variants: Array<{
    id: string; name: string; productType: string; price: number; compareAt: number | null
    sku: string; isActive: boolean; stock: { quantity: number; reserved: number; lowStock: number } | null
  }>
  fitments: Array<{ id: string; brand: string; model: string; yearFrom: number; yearTo: number; notes: string | null }>
}) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    sku: p.sku,
    images: p.images,
    specs: p.specs,
    isActive: p.isActive,
    isFeatured: p.isFeatured,
    category: p.category,
    brand: p.brand,
    variants: p.variants.map(mapVariant),
    fitments: p.fitments,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }
}
