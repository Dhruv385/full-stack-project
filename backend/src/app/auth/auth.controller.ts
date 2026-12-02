import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { getAuthClient, getRefreshCookie } from './auth.constants';
import {
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
  SignupDto,
} from './dto/auth.dto';
import { clearAuthCookies, setAuthCookies } from '../../common/cookies/cookies';
import { AuthedRequest, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) { }

  @Post('signup')
  async signup(
    @Body() dto: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const client = getAuthClient(req.header('x-auth-client'));
    const { user, tokens } = await this.auth.signup(dto, client);
    setAuthCookies(res, tokens, client);
    return { user };
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const client = getAuthClient(req.header('x-auth-client'));
    const { user, tokens } = await this.auth.login(dto, client);
    setAuthCookies(res, tokens, client);
    return { user };
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.password);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const client = getAuthClient(req.header('x-auth-client'));
    try {
      const { user, tokens } = await this.auth.refresh(
        req.cookies?.[getRefreshCookie(client)],
        client,
      );
      setAuthCookies(res, tokens, client);
      return { user };
    } catch (err) {
      clearAuthCookies(res, client);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const client = getAuthClient(req.header('x-auth-client'));
    await this.auth.logout(req.cookies?.[getRefreshCookie(client)], client);
    clearAuthCookies(res, client);
    return { message: 'Logged out' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: AuthedRequest) {
    return { user: await this.auth.getPublicUser(req.user!.sub) };
  }
}
