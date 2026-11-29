import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { WorkspaceContextGuard } from './workspace-context.guard';

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationsService, WorkspaceContextGuard],
  exports: [OrganizationsService, WorkspaceContextGuard],
})
export class OrganizationsModule {}
