import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuthedRequest, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { StorageService } from '../../common/storage/storage.service';
import { UpdateUserProfile } from './dto/update.dto';
import { UsersService } from './users.service';

@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  private readonly logger = new Logger(ProfileController.name);

  constructor(
    private readonly users: UsersService,
    private readonly storage: StorageService,
  ) { }
  @Get('data')
  getData(@Req() req: AuthedRequest) {
    return {
      message: 'This data is only visible to logged-in users.',
      userId: req.user!.sub,
      serverTime: new Date().toISOString(),
    };
  }

  @Patch()
  async updateProfile(@Req() req: AuthedRequest, @Body() body: UpdateUserProfile) {
    const user = await this.users.update(req.user!.sub, body);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        profileImageUrl: user.profileImageUrl,
      },
    };
  }

  @Post('image/upload-url')
  async createProfileImageUploadUrl(
    @Req() req: AuthedRequest,
    @Body() body: { contentType?: string },
  ) {
    const imageTypes = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/gif': 'gif',
      'image/webp': 'webp',
    } as Record<string, 'jpg' | 'png' | 'gif' | 'webp'>;
    const contentType = body?.contentType;
    const extension = contentType && Object.hasOwn(imageTypes, contentType)
      ? imageTypes[contentType]
      : undefined;
    if (!contentType || !extension) {
      throw new BadRequestException('Upload a valid PNG, JPEG, GIF, or WebP image');
    }

    const key = `profile-images/${req.user!.sub}/${randomUUID()}.${extension}`;
    const expiresIn = 300;
    const uploadUrl = await this.storage.createUploadUrl(key, contentType, expiresIn);
    return {
      uploadUrl,
      key,
      contentType,
      cacheControl: this.storage.uploadCacheControl,
      expiresIn,
    };
  }

  @Post('image/complete')
  @HttpCode(200)
  async completeProfileImageUpload(
    @Req() req: AuthedRequest,
    @Body() body: { key?: string },
  ) {
    const key = body?.key;
    if (!key || !key.startsWith(`profile-images/${req.user!.sub}/`)) {
      throw new BadRequestException('Invalid profile image upload key');
    }

    const image = await this.storage.inspectImageObject(key);
    if (
      image.contentLength === undefined ||
      image.contentLength < 1 ||
      image.contentLength > 5 * 1024 * 1024
    ) {
      await this.deleteFailedUpload(key);
      throw new BadRequestException('The image must be greater than 0 bytes and 5 MB or smaller');
    }

    const extension = getImageExtension(image.signature);
    if (!extension || image.contentType !== getImageContentType(extension)) {
      await this.deleteFailedUpload(key);
      throw new BadRequestException('Uploaded file is not a valid supported image');
    }

    const previousImageKey = (await this.users.findRequiredUser(req.user!.sub)).profileImageKey;
    let user;
    try {
      user = await this.users.updateProfileImage(req.user!.sub, key);
    } catch (error) {
      await this.deleteFailedUpload(key);
      throw error;
    }
    if (previousImageKey && previousImageKey !== key) {
      await this.deletePreviousImage(user.id, previousImageKey);
    }
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        profileImageUrl: user.profileImageUrl,
        notePermissions: user.notePermissions,
      },
    };
  }

  @Delete('image')
  async deleteProfileImage(@Req() req: AuthedRequest) {
    const user = await this.users.findRequiredUser(req.user!.sub);
    if (user.profileImageKey) {
      await this.storage.deleteObject(user.profileImageKey);
      const updatedUser = await this.users.clearProfileImage(user.id);
      return {
        user: {
          id: updatedUser.id,
          name: updatedUser.name,
          email: updatedUser.email,
          profileImageUrl: updatedUser.profileImageUrl,
          notePermissions: updatedUser.notePermissions,
        },
      };
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        profileImageUrl: null,
        notePermissions: user.notePermissions,
      },
    };
  }

  private async deletePreviousImage(userId: string, key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch (error) {
      this.logger.error(
        `Could not remove previous profile image for user ${userId}: ${getErrorText(error)}`,
      );
    }
  }

  private async deleteFailedUpload(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch (error) {
      this.logger.error(`Could not remove invalid profile image upload ${key}: ${getErrorText(error)}`);
    }
  }
}

function getErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getImageExtension(buffer: Buffer): 'jpg' | 'png' | 'gif' | 'webp' | undefined {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return 'png';
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) return 'jpg';
  if (
    buffer.length >= 6 &&
    ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6))
  ) return 'gif';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) return 'webp';
  return undefined;
}

function getImageContentType(extension: 'jpg' | 'png' | 'gif' | 'webp'): string {
  const contentTypes = {
    jpg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
  };
  return contentTypes[extension];
}
