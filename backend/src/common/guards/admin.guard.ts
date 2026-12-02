import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthedRequest } from './jwt-auth.guard';
import { UsersService } from '../../app/users/users.service';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly users: UsersService) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const userId = request.user?.sub;
    if (!userId) throw new UnauthorizedException();

    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException();
    if (!user.isActive) throw new UnauthorizedException('Account is inactive');
    if (user.role !== 'admin') {
      throw new ForbiddenException('Administrator access required');
    }

    return true;
  }
}
