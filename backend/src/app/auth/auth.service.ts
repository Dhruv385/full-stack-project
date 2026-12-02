import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { EmailService } from '../../common/email/email.service';
import { User, UsersService } from '../users/users.service';
import {
  ACCESS_TTL_SECONDS,
  AuthClient,
  JwtPayload,
  REFRESH_TTL_SECONDS,
  getSecret,
} from './auth.constants';
import { LoginDto, SignupDto } from './dto/auth.dto';

// We hash refresh tokens with SHA-256 (not bcrypt): bcrypt only reads the first 72 bytes,
// and the start of every JWT looks nearly identical.
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

const safeEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

export type PublicUser = Pick<
  User,
  'id' | 'name' | 'email' | 'lastLoginAt' | 'notePermissions' | 'profileImageUrl'
>;
const toPublic = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  lastLoginAt: u.lastLoginAt,
  notePermissions: u.notePermissions,
  profileImageUrl: u.profileImageUrl,
});

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly email: EmailService,
  ) { }

  async signup(dto: SignupDto, client: AuthClient = 'user') {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const createdUser = await this.users.create({ name: dto.name, email: dto.email, passwordHash });
    const lastLoginAt = await this.users.setLastLoginAt(createdUser.id);
    const user = { ...createdUser, lastLoginAt };
    const tokens = await this.issueTokens(user, client);
    return { user: toPublic(user), tokens };
  }

  async login(dto: LoginDto, client: AuthClient = 'user') {
    const user = await this.users.findByEmail(dto.email);
    const ok = user && (await bcrypt.compare(dto.password, user.passwordHash));
    // Same message for "no such user" and "wrong password", so attackers cannot probe for emails
    if (!user || !ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) {
      throw new UnauthorizedException(
        'Your account has been deactivated by an administrator. Please contact support.',
      );
    }

    const lastLoginAt = await this.users.setLastLoginAt(user.id);
    user.lastLoginAt = lastLoginAt;
    const tokens = await this.issueTokens(user, client);
    return { user: toPublic(user), tokens };
  }

  async forgotPassword(email: string) {
    const user = await this.users.findByEmail(email);
    if (user) {
      const token = randomBytes(32).toString('hex');
      const tokenHash = sha256(token);
      await this.users.setPasswordResetToken(
        user.id,
        tokenHash,
        Date.now() + PASSWORD_RESET_TTL_MS,
      );

      try {
        await this.email.sendPasswordResetEmail(user.email, token);
      } catch (error) {
        await this.users.clearPasswordResetToken(user.id, tokenHash);
        this.logger.error(
          `Failed to send password reset email: ${error instanceof Error ? error.message : String(error)}`,
        );
        throw error;
      }
    }

    return {
      message: 'If an account exists for that email, a password reset link has been sent.',
    };
  }

  async resetPassword(token: string, password: string) {
    const tokenHash = sha256(token);
    if (!(await this.users.hasValidPasswordResetToken(tokenHash))) {
      throw new UnauthorizedException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    if (!(await this.users.resetPassword(tokenHash, passwordHash))) {
      throw new UnauthorizedException('Invalid or expired password reset token');
    }
    return { message: 'Password has been reset. Please log in.' };
  }

  /** Exchange a valid refresh token for a brand-new access + refresh token (rotation). */
  async refresh(refreshToken: string | undefined, client: AuthClient = 'user') {
    if (!refreshToken) throw new UnauthorizedException('No refresh token');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: getSecret('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.users.findById(payload.sub);
    const currentHash = client === 'admin' ? user?.adminRefreshTokenHash : user?.refreshTokenHash;
    const matches = !!currentHash && safeEqual(currentHash, sha256(refreshToken));

    if (!user || !matches || !user.isActive) {
      // A valid-looking token that is NOT the latest one means it was reused (possibly stolen).
      // Revoke the session completely, so the user has to log in again.
      if (user) await this.users.setRefreshTokenHash(user.id, null, client);
      throw new UnauthorizedException('Refresh token is no longer valid');
    }

    const tokens = await this.issueTokens(user, client);
    return { user: toPublic(user), tokens };
  }

  async logout(refreshToken: string | undefined, client: AuthClient = 'user') {
    if (!refreshToken) return;
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: getSecret('JWT_REFRESH_SECRET'),
      });
    } catch {
      // Token already invalid or expired: nothing to revoke
      return;
    }
    await this.users.setRefreshTokenHash(payload.sub, null, client);
  }

  async getPublicUser(id: string): Promise<PublicUser> {
    const user = await this.users.findById(id);
    if (!user) throw new UnauthorizedException();
    return toPublic(user);
  }

  private async issueTokens(user: User, client: AuthClient) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email } satisfies JwtPayload,
      { secret: getSecret('JWT_ACCESS_SECRET'), expiresIn: ACCESS_TTL_SECONDS },
    );

    const refreshToken = await this.jwt.signAsync(
      // jti makes every refresh token unique, even if two are issued in the same second
      { sub: user.id, jti: randomUUID() },
      { secret: getSecret('JWT_REFRESH_SECRET'), expiresIn: REFRESH_TTL_SECONDS },
    );

    // Store only a hash of the refresh token. A leaked database then cannot be used to refresh sessions.
    await this.users.setRefreshTokenHash(user.id, sha256(refreshToken), client);

    return { accessToken, refreshToken };
  }
}
