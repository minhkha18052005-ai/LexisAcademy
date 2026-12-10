import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../generated/prisma/enums';
import { PaymentReportQueryDto } from './dto/payment-report-query.dto';
import { TuitionBalancesQueryDto } from './dto/tuition-balances-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('payments')
  @ApiOperation({ summary: 'Tổng hợp báo cáo thu học phí theo thời gian' })
  getPaymentsReport(@Query() query: PaymentReportQueryDto) {
    return this.reportsService.getPaymentsReport(query.from, query.to);
  }

  @Get('tuition-balances')
  @ApiOperation({ summary: 'Theo dõi học phí đã thu và số dư của ghi danh hiện hành' })
  getTuitionBalances(@Query() query: TuitionBalancesQueryDto) {
    return this.reportsService.getTuitionBalances(query);
  }

  @Get('admissions')
  @ApiOperation({ summary: 'Tổng hợp hồ sơ tuyển sinh theo thời gian tạo' })
  getAdmissionsReport(@Query() query: PaymentReportQueryDto) {
    return this.reportsService.getAdmissionsReport(query.from, query.to);
  }

  @Get('academic')
  @ApiOperation({ summary: 'Xem báo cáo tổng quan học tập' })
  getAcademicReport() {
    return this.reportsService.getAcademicReport();
  }

  @Get('data-integrity')
  @ApiOperation({ summary: 'Kiểm tra các buổi học trùng trong dữ liệu' })
  getDataIntegrityReport() {
    return this.reportsService.getDataIntegrityReport();
  }
}
