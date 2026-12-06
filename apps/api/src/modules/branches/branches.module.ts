import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { BranchesController } from './branches.controller.js';
import { BranchesService } from './branches.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [BranchesController],
  providers: [BranchesService],
})
export class BranchesModule {}
