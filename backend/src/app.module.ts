import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminModule } from './app/admin/admin.module';
import { AuthModule } from './app/auth/auth.module';
import { CommonModule } from './common/common.module';
import { EnvModule } from './common/env/env.module';
import { EnvService } from './common/env/env.service';
import { UsersModule } from './app/users/users.module';
import { NotesModule } from './app/notes/notes.module';
import { RolesModule } from './app/roles/roles.module';

@Module({
  imports: [
    EnvModule,
    MongooseModule.forRootAsync({
      imports: [EnvModule],
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        uri: env.get('MONGODB_URI') ?? 'mongodb://127.0.0.1:27017/auth_demo',
      }),
    }),
    CommonModule,
    AuthModule,
    UsersModule,
    RolesModule,
    NotesModule,
    AdminModule,
  ],
})
export class AppModule { }
