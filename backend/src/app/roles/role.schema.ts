import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { NotePermissions } from '../users/users.service';

@Schema({ timestamps: true, versionKey: false })
export class Role {
  @Prop({ required: true, unique: true, trim: true })
  name: string;

  @Prop({
    type: {
      readNotes: { type: Boolean, default: true },
      createNotes: { type: Boolean, default: false },
      updateNotes: { type: Boolean, default: false },
      deleteNotes: { type: Boolean, default: false },
    },
    required: true,
  })
  permissions: NotePermissions;

  @Prop({ type: Boolean, default: false })
  isDefault: boolean;
}

export type RoleDocument = HydratedDocument<Role>;
export const RoleSchema = SchemaFactory.createForClass(Role);
