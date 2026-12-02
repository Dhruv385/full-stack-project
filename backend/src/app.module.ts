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
      useFactory: (env: EnvService) => {
        const mongoUri = env.get('MONGODB_URI')?.trim();
        const isProduction = env.get('NODE_ENV') === 'production';

        if (!mongoUri && isProduction) {
          throw new Error(
            'MONGODB_URI is required in production. Set it to your MongoDB Atlas connection string in the hosting provider environment settings.',
          );
        }

        const uri = mongoUri || 'mongodb://127.0.0.1:27017/auth_demo';
        const protocolEnd = uri.indexOf('://');
        const protocol = protocolEnd === -1 ? '' : uri.slice(0, protocolEnd);
        const authority = protocolEnd === -1
          ? ''
          : uri.slice(protocolEnd + 3).split(/[/?#]/, 1)[0];
        const hostList = authority.slice(authority.lastIndexOf('@') + 1);
        const hasValidProtocol = protocol === 'mongodb' || protocol === 'mongodb+srv';
        const hasValidHosts =
          hostList.length > 0 &&
          !/[<>\s]/.test(hostList) &&
          hostList.split(',').every((host) => host.length > 0);

        if (!hasValidProtocol || !hasValidHosts) {
          throw new Error(
            'MONGODB_URI is malformed. Use the complete MongoDB Atlas connection string from Atlas → Database → Connect → Drivers (including the cluster hostname); do not include angle-bracket placeholders.',
          );
        }

        return { uri };
      },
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
