import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ClassTransfersService, type ClassTransferActor } from './class-transfers.service';
import { CreateClassTransferDto } from './dto/create-class-transfer.dto';
import { ClassTransfersQueryDto } from './dto/class-transfers-query.dto';
import { DecideClassTransferDto } from './dto/decide-class-transfer.dto';

type AuthenticatedRequest = { user?: Partial<ClassTransferActor> };

@ApiTags('Class Transfers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('class-transfers')
export class ClassTransfersController {
  constructor(private readonly transfers: ClassTransfersService) {}

  @Get('sources')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Ghi danh đang học có thể xem xét chuyển lớp' })
  listSources(@Req() request: AuthenticatedRequest) {
    return this.transfers.listSources(this.getActor(request));
  }

  @Get('targets')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Lớp có thể chuyển tới và trạng thái kiểm tra điều kiện' })
  listTargets(@Req() request: AuthenticatedRequest, @Query('sourceEnrollmentId') sourceEnrollmentId: string) {
    return this.transfers.listTargets(this.getActor(request), sourceEnrollmentId);
  }

  @Get('mine')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Yêu cầu chuyển lớp của học viên hoặc các con được liên kết' })
  listMine(@Req() request: AuthenticatedRequest) {
    return this.transfers.listMine(this.getActor(request));
  }

  @Post()
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Gửi yêu cầu chuyển lớp' })
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateClassTransferDto) {
    return this.transfers.create(this.getActor(request), dto);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Hủy yêu cầu chuyển lớp đang chờ' })
  cancel(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.transfers.cancel(this.getActor(request), id);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Hàng đợi yêu cầu chuyển lớp' })
  listPending(@Query() query: ClassTransfersQueryDto) {
    return this.transfers.listPending(query);
  }

  @Patch(':id/decision')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Duyệt hoặc từ chối yêu cầu; lớp tương đương khác khóa chỉ ADMIN duyệt' })
  decide(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() dto: DecideClassTransferDto) {
    return this.transfers.decide(this.getActor(request), id, dto);
  }

  @Get(':id/history')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Lịch sử quyết định chuyển lớp có kiểm tra quyền sở hữu' })
  history(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.transfers.history(this.getActor(request), id);
  }

  private getActor(request: AuthenticatedRequest): ClassTransferActor {
    const { userId, role } = request.user ?? {};
    if (!userId || !role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId, role };
  }
}
