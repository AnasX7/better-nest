import { IsString, Length, MinLength } from 'class-validator'

export class CreatePostDto {
  @IsString()
  @Length(1, 120)
  title!: string

  @IsString()
  @MinLength(1)
  content!: string
}
