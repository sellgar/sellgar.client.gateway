import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class OrderReferenceDto {
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const code = value.trim().toUpperCase();
    return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
  })
  @IsString()
  @Matches(/^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/)
  externalUuid: string;
}
