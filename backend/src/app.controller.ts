import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';

@Controller()
@ApiTags('System')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Kiểm tra ứng dụng đang phản hồi' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health/database')
  @ApiOperation({ summary: 'Kiểm tra kết nối cơ sở dữ liệu' })
  getDatabaseHealth() {
    return this.appService.getDatabaseHealth();
  }
}
