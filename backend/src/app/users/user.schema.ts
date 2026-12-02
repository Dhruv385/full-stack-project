import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import type { UserRole } from './users.service';

@Schema({ timestamps: true, versionKey: false })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ type: String, required: true, enum: ['user', 'admin'], default: 'user' })
  role: UserRole;

  @Prop({ type: Types.ObjectId, ref: 'Role', default: null })
  permissionRoleId: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  profileImageKey: string | null;

  @Prop({ type: Date, default: null })
  lastLoginAt: Date | null;

  @Prop({ type: Boolean, default: true })
  isActive: boolean;

  @Prop({
    type: {
      readNotes: { type: Boolean, default: true },
      createNotes: { type: Boolean, default: false },
      updateNotes: { type: Boolean, default: false },
      deleteNotes: { type: Boolean, default: false },
    },
    default: {
      readNotes: true,
      createNotes: false,
      updateNotes: false,
      deleteNotes: false,
    },
  })
  notePermissions: {
    readNotes: boolean;
    createNotes: boolean;
    updateNotes: boolean;
    deleteNotes: boolean;
  };

  @Prop({ type: String, default: null, select: false })
  refreshTokenHash: string | null;

  @Prop({ type: String, default: null, select: false })
  adminRefreshTokenHash: string | null;

  @Prop({ type: String, default: null, select: false })
  passwordResetTokenHash: string | null;

  @Prop({ type: Date, default: null, select: false })
  passwordResetExpiresAt: Date | null;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
