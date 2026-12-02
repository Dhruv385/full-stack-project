import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User as UserModel } from '../users/user.schema';
import type { NotePermissions } from '../users/users.service';
import { Role as RoleModel, RoleDocument } from './role.schema';

export interface Role {
  id: string;
  name: string;
  permissions: NotePermissions;
  isDefault: boolean;
}

const READ_ONLY: NotePermissions = {
  readNotes: true,
  createNotes: false,
  updateNotes: false,
  deleteNotes: false,
};

const DEFAULT_ROLES: Array<{ name: string; permissions: NotePermissions; isDefault?: boolean }> = [
  { name: 'Viewer', permissions: READ_ONLY, isDefault: true },
  {
    name: 'Note Writer',
    permissions: { ...READ_ONLY, createNotes: true },
  },
  {
    name: 'Note Editor',
    permissions: { ...READ_ONLY, createNotes: true, updateNotes: true },
  },
  {
    name: 'Note Manager',
    permissions: {
      readNotes: true,
      createNotes: true,
      updateNotes: true,
      deleteNotes: true,
    },
  },
];

@Injectable()
export class RolesService implements OnModuleInit {
  constructor(
    @InjectModel(RoleModel.name) private readonly roleModel: Model<RoleModel>,
    @InjectModel(UserModel.name) private readonly userModel: Model<UserModel>,
  ) {}

  async onModuleInit(): Promise<void> {
    for (const role of DEFAULT_ROLES) {
      await this.roleModel.updateOne(
        { name: role.name },
        { $setOnInsert: { ...role } },
        { upsert: true },
      ).exec();
    }

    await this.migrateLegacyPermissions();
    await this.syncAssignedRolePermissions();
  }

  async list(): Promise<Role[]> {
    const roles = await this.roleModel.find().sort({ isDefault: -1, name: 1 }).exec();
    return roles.map((role) => this.toRole(role));
  }

  async findById(id: string): Promise<Role | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const role = await this.roleModel.findById(id).exec();
    return role ? this.toRole(role) : undefined;
  }

  async create(name: string): Promise<Role> {
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      throw new BadRequestException('Role name must be between 2 and 40 characters');
    }
    try {
      const role = await this.roleModel.create({
        name: trimmedName,
        permissions: READ_ONLY,
        isDefault: false,
      });
      return this.toRole(role);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A role with this name already exists');
      }
      throw error;
    }
  }

  async updatePermissions(id: string, permissions: NotePermissions): Promise<Role> {
    const role = await this.findRequiredDocument(id);
    role.permissions = permissions;
    await role.save();
    await this.userModel.updateMany(
      { permissionRoleId: role._id },
      { $set: { notePermissions: permissions } },
    ).exec();
    return this.toRole(role);
  }

  async updateName(id: string, name: string): Promise<Role> {
    const role = await this.findRequiredDocument(id);
    if (role.isDefault) {
      throw new BadRequestException('Default roles cannot be renamed');
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      throw new BadRequestException('Role name must be between 2 and 40 characters');
    }
    role.name = trimmedName;
    try {
      await role.save();
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A role with this name already exists');
      }
      throw error;
    }
    return this.toRole(role);
  }

  async delete(id: string): Promise<void> {
    const role = await this.findRequiredDocument(id);
    if (role.isDefault) {
      throw new BadRequestException('Default roles cannot be deleted');
    }

    const assignedUsers = await this.userModel.countDocuments({
      permissionRoleId: role._id,
    }).exec();
    if (assignedUsers > 0) {
      throw new BadRequestException(
        `Cannot delete this role while ${assignedUsers} user${assignedUsers === 1 ? ' is' : 's are'} assigned. Reassign them first.`,
      );
    }

    await this.roleModel.deleteOne({ _id: role._id }).exec();
  }

  async hasPermission(roleId: string | null, permission: keyof NotePermissions): Promise<boolean> {
    if (!roleId) return false;
    const role = await this.findById(roleId);
    return role?.permissions[permission] ?? false;
  }

  async findRequiredDocument(id: string): Promise<RoleDocument> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid role id');
    const role = await this.roleModel.findById(id).exec();
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  private async migrateLegacyPermissions(): Promise<void> {
    const users = await this.userModel.find({
      $or: [
        { permissionRoleId: { $exists: false } },
        { permissionRoleId: null },
      ],
    }).exec();

    for (const user of users) {
      const permissions: NotePermissions = {
        readNotes: true,
        createNotes: user.notePermissions?.createNotes ?? false,
        updateNotes: user.notePermissions?.updateNotes ?? false,
        deleteNotes: user.notePermissions?.deleteNotes ?? false,
      };
      let role = await this.roleModel.findOne({
        'permissions.readNotes': permissions.readNotes,
        'permissions.createNotes': permissions.createNotes,
        'permissions.updateNotes': permissions.updateNotes,
        'permissions.deleteNotes': permissions.deleteNotes,
      }).exec();

      if (!role) {
        const enabled = [
          permissions.createNotes && 'create',
          permissions.updateNotes && 'update',
          permissions.deleteNotes && 'delete',
        ].filter((permission): permission is string => !!permission);
        const name = enabled.length
          ? `Migrated: ${enabled.join(' + ')} notes`
          : 'Migrated: read-only notes';
        role = await this.roleModel.create({ name, permissions });
      }

      user.permissionRoleId = role._id;
      await user.save();
    }
  }

  private async syncAssignedRolePermissions(): Promise<void> {
    const roles = await this.roleModel.find().exec();
    for (const role of roles) {
      await this.userModel.updateMany(
        { permissionRoleId: role._id },
        {
          $set: {
            notePermissions: {
              readNotes: role.permissions?.readNotes ?? true,
              createNotes: role.permissions?.createNotes ?? false,
              updateNotes: role.permissions?.updateNotes ?? false,
              deleteNotes: role.permissions?.deleteNotes ?? false,
            },
          },
        },
      ).exec();
    }
  }

  private toRole(document: RoleDocument): Role {
    return {
      id: document._id.toString(),
      name: document.name,
      permissions: {
        readNotes: document.permissions?.readNotes ?? true,
        createNotes: document.permissions?.createNotes ?? false,
        updateNotes: document.permissions?.updateNotes ?? false,
        deleteNotes: document.permissions?.deleteNotes ?? false,
      },
      isDefault: document.isDefault ?? false,
    };
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }
}
