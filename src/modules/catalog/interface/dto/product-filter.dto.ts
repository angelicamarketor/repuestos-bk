import { IsOptional, IsInt, IsString, IsBoolean, IsEnum, Min, Max } from 'class-validator'
import { Transform, Type } from 'class-transformer'
import { ProductType } from '@prisma/client'

export enum SortOrder {
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  NEWEST = 'newest',
}

export class ProductFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20

  @IsOptional()
  @IsString()
  category?: string

  @IsOptional()
  @IsString()
  brand?: string

  @IsOptional()
  @IsString()
  vehicleBrand?: string

  @IsOptional()
  @IsString()
  vehicleModel?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  vehicleYear?: number

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  featured?: boolean

  @IsOptional()
  @IsString()
  search?: string

  @IsOptional()
  @IsEnum(SortOrder)
  sort?: SortOrder

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number

  @IsOptional()
  @IsEnum(ProductType)
  type?: ProductType
}
