import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model, Types } from 'mongoose';
import type { AuthClient } from '../auth/auth.constants';
import { Role as RoleModel } from '../roles/role.schema';
import { StorageService } from '../../common/storage/storage.service';
import { User as UserModel, UserDocument } from './user.schema';

export type UserRole = 'user' | 'admin';

export interface NotePermissions {
  readNotes: boolean;
  createNotes: boolean;
  updateNotes: boolean;
  deleteNotes: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  permissionRoleId: string | null;
  profileImageKey: string | null;
  profileImageUrl: string | null;
  lastLoginAt: Date | null;
  isActive: boolean;
  notePermissions: NotePermissions;
  refreshTokenHash: string | null;
  adminRefreshTokenHash: string | null;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: number | null;
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  role?: UserRole;
  isActive?: boolean;
  permissionRoleId?: string;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(UserModel.name) private readonly userModel: Model<UserModel>,
    @InjectModel(RoleModel.name) private readonly roleModel: Model<RoleModel>,
    private readonly storage: StorageService,
  ) {}

  async onModuleInit() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!email && !password) return;
    if (!email || !password) {
      throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap an admin');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('ADMIN_EMAIL must be a valid email address');
    }
    if (password.length < 6) {
      throw new Error('ADMIN_PASSWORD must be at least 6 characters');
    }

    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      let changed = false;
      if (existing.role !== 'admin') {
        existing.role = 'admin';
        changed = true;
      }
      if (!existing.permissionRoleId) {
        existing.permissionRoleId = await this.getDefaultRoleId();
        changed = true;
      }
      if (changed) {
        await existing.save();
      }
      this.logger.log(`Bootstrapped administrator role for ${email}`);
      return;
    }

    try {
      await this.userModel.create({
        name: 'Administrator',
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'admin',
        permissionRoleId: await this.getDefaultRoleId(),
      });
      this.logger.log(`Created bootstrap administrator ${email}`);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const racedUser = await this.userModel.findOne({ email }).exec();
      if (!racedUser) throw error;
      racedUser.role = 'admin';
      if (!racedUser.permissionRoleId) {
        racedUser.permissionRoleId = await this.getDefaultRoleId();
      }
      await racedUser.save();
      this.logger.log(`Bootstrapped administrator role for ${email}`);
    }
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const document = await this.userModel
      .findOne({ email: email.trim().toLowerCase() })
      .select('+passwordHash +refreshTokenHash +adminRefreshTokenHash +passwordResetTokenHash +passwordResetExpiresAt')
      .exec();
    return document ? this.withRolePermissions(this.toUser(document)) : undefined;
  }

  async findById(id: string): Promise<User | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const document = await this.userModel
      .findById(id)
      .select('+passwordHash +refreshTokenHash +adminRefreshTokenHash +passwordResetTokenHash +passwordResetExpiresAt')
      .exec();
    return document ? this.withRolePermissions(this.toUser(document)) : undefined;
  }

  async create(data: { name: string; email: string; passwordHash: string }): Promise<User> {
    try {
      const defaultRole = await this.roleModel.findOne({ isDefault: true }).exec();
      if (!defaultRole) throw new Error('The default Viewer role has not been initialized');
      const document = await this.userModel.create({
        ...data,
        email: data.email.trim().toLowerCase(),
        permissionRoleId: defaultRole._id,
      });
      return this.withRolePermissions(this.toUser(document));
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }

  async setPasswordResetToken(id: string, tokenHash: string, expiresAt: number): Promise<void> {
    await this.userModel.updateOne(
      { _id: id },
      { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: new Date(expiresAt) } },
    ).exec();
  }

  async clearPasswordResetToken(id: string, tokenHash?: string): Promise<void> {
    const filter: Record<string, unknown> = { _id: id };
    if (tokenHash) filter.passwordResetTokenHash = tokenHash;
    await this.userModel.updateOne(
      filter,
      { $set: { passwordResetTokenHash: null, passwordResetExpiresAt: null } },
    ).exec();
  }

  async hasValidPasswordResetToken(tokenHash: string): Promise<boolean> {
    return !!(await this.userModel.exists({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    }));
  }

  async resetPassword(tokenHash: string, passwordHash: string): Promise<boolean> {
    const document = await this.userModel.findOneAndUpdate(
      {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
      },
      {
        $set: { passwordHash, refreshTokenHash: null, adminRefreshTokenHash: null },
        $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      },
      { new: true },
    ).exec();
    return !!document;
  }

  async setRefreshTokenHash(
    id: string,
    hash: string | null,
    client: AuthClient = 'user',
  ): Promise<void> {
    const field = client === 'admin' ? 'adminRefreshTokenHash' : 'refreshTokenHash';
    await this.userModel.updateOne({ _id: id }, { $set: { [field]: hash } }).exec();
  }

  async setLastLoginAt(id: string): Promise<Date> {
    const lastLoginAt = new Date();
    const result = await this.userModel
      .updateOne({ _id: id }, { $set: { lastLoginAt } })
      .exec();
    if (result.matchedCount !== 1) {
      throw new NotFoundException('Could not record user login time');
    }
    return lastLoginAt;
  }

  async updateProfileImage(id: string, profileImageKey: string): Promise<User> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid user id');
    const document = await this.userModel.findByIdAndUpdate(
      id,
      { $set: { profileImageKey } },
      { new: true, runValidators: true },
    )
      .select('+passwordHash +refreshTokenHash +adminRefreshTokenHash +passwordResetTokenHash +passwordResetExpiresAt')
      .exec();
    if (!document) throw new NotFoundException('User not found');
    return this.withRolePermissions(this.toUser(document));
  }

  async clearProfileImage(id: string): Promise<User> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid user id');
    const document = await this.userModel.findByIdAndUpdate(
      id,
      { $set: { profileImageKey: null } },
      { new: true, runValidators: true },
    )
      .select('+passwordHash +refreshTokenHash +adminRefreshTokenHash +passwordResetTokenHash +passwordResetExpiresAt')
      .exec();
    if (!document) throw new NotFoundException('User not found');
    return this.withRolePermissions(this.toUser(document));
  }

  async update(id: string, data: UpdateUserData): Promise<User> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid user id');
    const updates: UpdateUserData = {};
    let assignedPermissions: NotePermissions | undefined;
    if (data.email !== undefined) updates.email = data.email.trim().toLowerCase();
    if (data.name !== undefined) updates.name = data.name;
    if (data.role !== undefined) updates.role = data.role;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    if (data.permissionRoleId !== undefined) {
      if (!Types.ObjectId.isValid(data.permissionRoleId)) {
        throw new BadRequestException('Invalid permission role id');
      }
      const assignedRole = await this.roleModel.findById(data.permissionRoleId).exec();
      if (!assignedRole) throw new NotFoundException('Permission role not found');
      updates.permissionRoleId = data.permissionRoleId;
      assignedPermissions = {
        readNotes: assignedRole.permissions?.readNotes ?? true,
        createNotes: assignedRole.permissions?.createNotes ?? false,
        updateNotes: assignedRole.permissions?.updateNotes ?? false,
        deleteNotes: assignedRole.permissions?.deleteNotes ?? false,
      };
    }
    const setUpdates: Record<string, unknown> = { ...updates };
    if (assignedPermissions) setUpdates.notePermissions = assignedPermissions;

    try {
      const document = await this.userModel.findByIdAndUpdate(
        id,
        {
          $set: {
            ...setUpdates,
            ...(data.isActive === false
              ? { refreshTokenHash: null, adminRefreshTokenHash: null }
              : {}),
          },
        },
        { new: true, runValidators: true },
      )
        .select('+passwordHash +refreshTokenHash +adminRefreshTokenHash +passwordResetTokenHash +passwordResetExpiresAt')
        .exec();
      if (!document) throw new NotFoundException('User not found');
      return this.withRolePermissions(this.toUser(document));
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }

  async list(
    page: number,
    limit: number,
    search = '',
  ): Promise<{ users: User[]; total: number }> {
    const filter = {
      role: 'user' as const,
      ...(search ? { name: { $regex: escapeRegex(search), $options: 'i' } } : {}),
    };
    const [documents, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ createdAt: -1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.userModel.countDocuments(filter).exec(),
    ]);
    return { users: documents.map((document) => this.toUser(document)), total };
  }

  async adminUpdate(id: string, data: UpdateUserData, actorId: string): Promise<User> {
    const current = await this.findRequiredUser(id);
    if (current.id === actorId && data.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account');
    }
    if (current.id === actorId && data.role === 'user') {
      throw new BadRequestException('You cannot remove your own administrator role');
    }
    if (
      current.role === 'admin' &&
      ((data.role === 'user') || (data.isActive === false && current.isActive))
    ) {
      await this.ensureAnotherActiveAdminExists(current.id);
    }
    return this.update(id, data);
  }

  async adminDelete(id: string, actorId: string): Promise<void> {
    const current = await this.findRequiredUser(id);
    if (current.id === actorId) {
      throw new BadRequestException('You cannot delete your own account from the admin API');
    }
    if (current.role === 'admin' && current.isActive) {
      await this.ensureAnotherActiveAdminExists(current.id);
    }

    await this.userModel.deleteOne({ _id: id }).exec();
  }

  async findRequiredUser(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid user id');
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private async ensureAnotherActiveAdminExists(excludedId: string) {
    const count = await this.userModel.countDocuments({
      role: 'admin',
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
      _id: { $ne: excludedId },
    }).exec();
    if (count === 0) {
      throw new BadRequestException('The last active administrator cannot be demoted, deactivated, or deleted');
    }
  }

  private toUser(document: UserDocument): User {
    return {
      id: document._id.toString(),
      name: document.name,
      email: document.email,
      passwordHash: document.passwordHash,
      role: document.role,
      permissionRoleId: document.permissionRoleId?.toString() ?? null,
      profileImageKey: document.profileImageKey ?? null,
      profileImageUrl: null,
      lastLoginAt: document.lastLoginAt ?? null,
      isActive: document.isActive ?? true,
      notePermissions: {
        readNotes: document.notePermissions?.readNotes ?? true,
        createNotes: document.notePermissions?.createNotes ?? false,
        updateNotes: document.notePermissions?.updateNotes ?? false,
        deleteNotes: document.notePermissions?.deleteNotes ?? false,
      },
      refreshTokenHash: document.refreshTokenHash ?? null,
      adminRefreshTokenHash: document.adminRefreshTokenHash ?? null,
      passwordResetTokenHash: document.passwordResetTokenHash ?? null,
      passwordResetExpiresAt: document.passwordResetExpiresAt?.getTime() ?? null,
    };
  }

  private async withRolePermissions(user: User): Promise<User> {
    const profileImageUrl = user.profileImageKey
      ? await this.storage.createReadUrl(user.profileImageKey)
      : null;

    if (!user.permissionRoleId) {
      return {
        ...user,
        profileImageUrl,
        notePermissions: {
          readNotes: false,
          createNotes: false,
          updateNotes: false,
          deleteNotes: false,
        },
      };
    }

    const role = await this.roleModel.findById(user.permissionRoleId).exec();
    return {
      ...user,
      profileImageUrl,
      notePermissions: {
        readNotes: role?.permissions?.readNotes ?? false,
        createNotes: role?.permissions?.createNotes ?? false,
        updateNotes: role?.permissions?.updateNotes ?? false,
        deleteNotes: role?.permissions?.deleteNotes ?? false,
      },
    };
  }

  private async getDefaultRoleId(): Promise<Types.ObjectId> {
    const role = await this.roleModel.findOne({ isDefault: true }).exec();
    if (!role) throw new Error('The default Viewer role has not been initialized');
    return role._id;
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
