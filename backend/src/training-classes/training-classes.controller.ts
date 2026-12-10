import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateTrainingClassDto } from './dto/create-training-class.dto';
import { UpdateTrainingClassDto } from './dto/update-training-class.dto';
import { ManagedTrainingClassesQueryDto } from './dto/managed-training-classes-query.dto';
import { TrainingClassesService } from './training-classes.service';

@ApiTags('Training Classes')
@Controller('training-classes')
export class TrainingClassesController {
  constructor(
    private readonly trainingClassesService: TrainingClassesService,
  ) {}

  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo lớp học từ khóa học và lịch dự kiến' })
  create(@Body() dto: CreateTrainingClassDto) {
    return this.trainingClassesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Liệt kê các lớp đang mở ghi danh' })
  findAll() {
    return this.trainingClassesService.findAll();
  }

  @Get('managed')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Liệt kê lớp dành cho nhân viên quản lý' })
  findManaged(@Query() query: ManagedTrainingClassesQueryDto) {
    return Object.keys(query).length > 0
      ? this.trainingClassesService.findManagedPage(query)
      : this.trainingClassesService.findManaged();
  }

  @Get('assigned')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Giáo viên xem các lớp được phân công' })
  findAssigned(@Req() req: { user?: { userId?: string } }) {
    const teacherId = req.user?.userId;
    if (!teacherId) {
      throw new UnauthorizedException('Token không chứa mã giáo viên');
    }
    return this.trainingClassesService.findAssignedToTeacher(teacherId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem lớp còn chỗ đang mở ghi danh' })
  findOne(@Param('id') id: string) {
    return this.trainingClassesService.findPublicById(id);
  }

  @Patch(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật thông tin hoặc trạng thái lớp học' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTrainingClassDto,
  ) {
    return this.trainingClassesService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xóa lớp học chưa có dữ liệu phụ thuộc' })
  remove(@Param('id') id: string) {
    return this.trainingClassesService.remove(id);
  }
}
