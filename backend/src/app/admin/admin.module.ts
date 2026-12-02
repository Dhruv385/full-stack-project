import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module';
import { AdminGuard } from '../../common/guards/admin.guard';
import { UsersModule } from '../users/users.module';
import { AdminController } from './admin.controller';
import { RolesController } from './roles.controller';
import { RolesModule } from '../roles/roles.module';

@Module({
  imports: [CommonModule, UsersModule, RolesModule],
  controllers: [AdminController, RolesController],
  providers: [AdminGuard],
})
export class AdminModule {}
