import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthedRequest, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AdminGuard } from '../../common/guards/admin.guard';
import { UsersService } from '../users/users.service';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { AssignRoleDto } from './dto/assign-role.dto';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async listUsers(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
    @Query('search') search = '',
  ) {
    if (page < 1 || limit < 1 || limit > 100) {
      throw new BadRequestException('page must be positive and limit must be between 1 and 100');
    }
    if (search.length > 100) {
      throw new BadRequestException('search must be 100 characters or fewer');
    }

    const result = await this.users.list(page, limit, search.trim());
    return {
      users: result.users.map((user) => this.toPublicUser(user)),
      total: result.total,
      page,
      limit,
    };
  }

  @Get(':id')
  async getUser(@Param('id') id: string) {
    return { user: this.toPublicUser(await this.users.findRequiredUser(id)) };
  }

  @Patch(':id/permission-role')
  async assignPermissionRole(
    @Param('id') id: string,
    @Req() request: AuthedRequest,
    @Body() dto: AssignRoleDto,
  ) {
    const user = await this.users.adminUpdate(id, dto, request.user!.sub);
    return { user: this.toPublicUser(user) };
  }

  @Patch(':id')
  async updateUser(
    @Param('id') id: string,
    @Req() request: AuthedRequest,
    @Body() dto: UpdateAdminUserDto,
  ) {
    const user = await this.users.adminUpdate(id, dto, request.user!.sub);
    return { user: this.toPublicUser(user) };
  }

  @Delete(':id')
  async deleteUser(@Param('id') id: string, @Req() request: AuthedRequest) {
    await this.users.adminDelete(id, request.user!.sub);
    return { message: 'User deleted' };
  }

  private toPublicUser(user: Awaited<ReturnType<UsersService['findRequiredUser']>>) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      lastLoginAt: user.lastLoginAt,
      status: user.isActive === false ? 'inactive' : 'active',
      isActive: user.isActive !== false,
      role: user.role,
      permissionRoleId: user.permissionRoleId,
    };
  }
}
