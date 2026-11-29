import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Audit, CurrentUser, type AuthenticatedUser } from '@nairacloud/common';
import { OrganizationsService } from './organizations.service';

class CreateWorkspaceDto {
  @ApiProperty({ example: 'Production' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

class RenameWorkspaceDto {
  @ApiProperty({ example: 'Production' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

@ApiTags('Organizations and workspaces')
@ApiCookieAuth('access-cookie')
@Controller()
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get('organizations/me')
  listOrganizations(@CurrentUser() user: AuthenticatedUser) {
    return this.organizations.listForUser(user.id);
  }

  @Get('organizations/:organizationId/workspaces')
  listWorkspaces(
    @CurrentUser() user: AuthenticatedUser,
    @Param('organizationId') organizationId: string,
  ) {
    return this.organizations.listWorkspaces(user.id, organizationId);
  }

  @Post('organizations/:organizationId/workspaces')
  @Audit({ action: 'workspace.create', resource: 'Workspace' })
  createWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateWorkspaceDto,
  ) {
    return this.organizations.createWorkspace(user.id, organizationId, dto.name);
  }

  @Patch('workspaces/:workspaceId')
  @Audit({ action: 'workspace.rename', resource: 'Workspace' })
  renameWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: RenameWorkspaceDto,
  ) {
    return this.organizations.renameWorkspace(user.id, workspaceId, dto.name);
  }

  @Get('workspaces/:workspaceId')
  getWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.organizations.getWorkspaceForUser(user.id, workspaceId);
  }
}
