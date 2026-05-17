import { IsString, IsNotEmpty } from 'class-validator'

export class VehicleModelsQueryDto {
  @IsString()
  @IsNotEmpty()
  brand: string
}

export class VehicleYearsQueryDto {
  @IsString()
  @IsNotEmpty()
  brand: string

  @IsString()
  @IsNotEmpty()
  model: string
}
