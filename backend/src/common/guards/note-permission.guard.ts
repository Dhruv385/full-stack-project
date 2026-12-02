import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UsersService, type NotePermissions } from '../../app/users/users.service';
import { RolesService } from '../../app/roles/roles.service';
import type { AuthedRequest } from './jwt-auth.guard';

export type NotePermission = keyof NotePermissions;
export const NOTE_PERMISSION_KEY = 'note_permission';

export const RequireNotePermission = (permission: NotePermission) =>
  SetMetadata(NOTE_PERMISSION_KEY, permission);

@Injectable()
export class NotePermissionGuard implements CanActivate {
  constructor(
    private readonly users: UsersService,
    private readonly roles: RolesService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<NotePermission>(
      NOTE_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!permission) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const userId = request.user?.sub;
    if (!userId) throw new UnauthorizedException();

    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException();
    if (!user.isActive) throw new UnauthorizedException('Account is inactive');
    if (!(await this.roles.hasPermission(user.permissionRoleId, permission))) {
      throw new ForbiddenException(`Permission required: ${permission}`);
    }

    return true;
  }
}
