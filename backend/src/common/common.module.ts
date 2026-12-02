import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EmailService } from './email/email.service';
import { EnvModule } from './env/env.module';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [EnvModule, StorageModule, JwtModule.register({})],
  providers: [EmailService, JwtAuthGuard],
  exports: [EmailService, EnvModule, StorageModule, JwtModule, JwtAuthGuard],
})
export class CommonModule {}
