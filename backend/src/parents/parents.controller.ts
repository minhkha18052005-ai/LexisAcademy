import {
  Controller,
  Get,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ParentsService } from './parents.service';

interface AuthenticatedParent {
  userId: string;
  role: UserRole;
}

@ApiTags('Parents')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.PARENT)
@Controller('parents')
export class ParentsController {
  constructor(private readonly parentsService: ParentsService) {}

  @Get('me/children')
  @ApiOperation({ summary: 'Phụ huynh xem danh sách con đã liên kết' })
  findMyChildren(@Req() req: { user?: Partial<AuthenticatedParent> }) {
    const parentId = req.user?.userId;
    if (!parentId || req.user?.role !== UserRole.PARENT) {
      throw new UnauthorizedException('Token không chứa tài khoản phụ huynh');
    }

    return this.parentsService.findMyChildren(parentId);
  }
}
