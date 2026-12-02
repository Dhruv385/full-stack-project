import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { RolesService } from '../roles/roles.service';

@Controller('admin/roles')
@UseGuards(JwtAuthGuard, AdminGuard)
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  async list() {
    return { roles: await this.roles.list() };
  }

  @Post()
  async create(@Body() dto: CreateRoleDto) {
    return { role: await this.roles.create(dto.name) };
  }

  @Patch(':id')
  async updateName(
    @Param('id') id: string,
    @Body() dto: CreateRoleDto,
  ) {
    return { role: await this.roles.updateName(id, dto.name) };
  }

  @Patch(':id/permissions')
  async updatePermissions(
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return { role: await this.roles.updatePermissions(id, dto) };
  }

  @Delete(':id')
  @HttpCode(200)
  async delete(@Param('id') id: string) {
    await this.roles.delete(id);
    return { message: 'Role deleted' };
  }
}
