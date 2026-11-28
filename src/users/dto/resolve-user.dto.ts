import { IsString, Length, Matches } from 'class-validator';

export class ResolveUserDto {
  @IsString()
  @Length(1, 128)
  @Matches(/^\S(?:[\s\S]*\S)?$/u, {
    message: 'id1 must not start or end with whitespace',
  })
  id1!: string;

  @IsString()
  @Length(1, 128)
  @Matches(/^\S(?:[\s\S]*\S)?$/u, {
    message: 'id2 must not start or end with whitespace',
  })
  id2!: string;
}
