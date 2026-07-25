import { IsString, IsBoolean, IsOptional, MinLength } from 'class-validator';

export class ReplyTicketDto {
  @IsString()
  @MinLength(1)
  message: string;

  /** Internal note — only visible to support agents, not the student */
  @IsBoolean()
  @IsOptional()
  isInternal?: boolean;
}
