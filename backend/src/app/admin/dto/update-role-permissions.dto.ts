import { IsBoolean } from 'class-validator';

export class UpdateRolePermissionsDto {
  @IsBoolean()
  readNotes: boolean;

  @IsBoolean()
  createNotes: boolean;

  @IsBoolean()
  updateNotes: boolean;

  @IsBoolean()
  deleteNotes: boolean;
}
