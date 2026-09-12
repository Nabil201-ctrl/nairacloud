import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@nairacloud/common';
import { PlansService } from './plans.service';

@ApiTags('Plans')
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Public catalog of sellable plans' })
  list() {
    return this.plans.listPublic();
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string) {
    return this.plans.get(id);
  }
}
