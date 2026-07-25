import { PartialType } from '@nestjs/mapped-types';
import { CreateModuleDto } from './create-module.dto';
import { OmitType } from '@nestjs/mapped-types';

export class UpdateModuleDto extends PartialType(
  OmitType(CreateModuleDto, ['courseId'] as const),
) {}
