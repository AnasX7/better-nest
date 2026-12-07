import { IsString, Length, MinLength, ValidateIf } from 'class-validator'

export class UpdatePostDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 120)
  title?: string

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  content?: string
}
