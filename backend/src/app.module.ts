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
        if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
          throw new Error(
            'MONGODB_URI must start with mongodb:// or mongodb+srv://. Check the connection string in your hosting provider environment settings.',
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
