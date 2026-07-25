import { IsString, IsOptional, IsMongoId, IsIn, MinLength, IsArray } from 'class-validator';

export class CreateTicketDto {
  @IsString()
  @MinLength(5)
  subject: string;

  @IsString()
  @MinLength(10)
  description: string;

  @IsMongoId()
  @IsOptional()
  courseId?: string;

  @IsMongoId()
  @IsOptional()
  orderId?: string;

  @IsString()
  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: string;

  @IsArray()
  @IsOptional()
  attachments?: string[];
}
