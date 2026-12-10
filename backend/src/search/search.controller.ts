import {
  Controller,
  Get,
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
import { GlobalSearchQueryDto } from './dto/global-search-query.dto';
import { SearchActor, SearchService } from './search.service';

type AuthenticatedRequest = { user?: Partial<SearchActor> };

@ApiTags('Search')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(
  UserRole.ADMIN,
  UserRole.TRAINING_STAFF,
  UserRole.TEACHER,
  UserRole.STUDENT,
  UserRole.PARENT,
)
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Tìm kiếm toàn cục theo quyền tài khoản',
    description:
      'Tìm khóa học, lớp và người dùng trong phạm vi mà vai trò hiện tại được phép xem.',
  })
  search(@Req() request: AuthenticatedRequest, @Query() query: GlobalSearchQueryDto) {
    const actor = request.user;
    if (!actor?.userId || !actor.role) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    }
    return this.searchService.search(
      { userId: actor.userId, role: actor.role },
      query,
    );
  }
}
