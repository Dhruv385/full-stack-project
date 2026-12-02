import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { getAccessCookie, getAuthClient, JwtPayload } from '../../app/auth/auth.constants';
import { EnvService } from '../env/env.service';

export type AuthedRequest = Request & { user?: JwtPayload };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly env: EnvService,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const client = getAuthClient(request.header('x-auth-client'));
    const token = request.cookies?.[getAccessCookie(client)] as string | undefined;
    if (!token) throw new UnauthorizedException('No access token');

    try {
      request.user = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.env.getRequired('JWT_ACCESS_SECRET'),
      });
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
