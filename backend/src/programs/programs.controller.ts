import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateTrainingProgramDto } from './dto/create-training-program.dto';
import { UpdateTrainingProgramDto } from './dto/update-training-program.dto';
import { ProgramsService } from './programs.service';

@ApiTags('Training programs')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Get()
  @ApiOperation({ summary: 'Liệt kê chương trình đào tạo' })
  findAll() {
    return this.programsService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Tạo chương trình đào tạo' })
  create(@Body() dto: CreateTrainingProgramDto) {
    return this.programsService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật hoặc tạm ngừng chương trình đào tạo' })
  update(@Param('id') id: string, @Body() dto: UpdateTrainingProgramDto) {
    return this.programsService.update(id, dto);
  }
}
