import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RegisterUserDto } from './dto/register-user.dto';
import { CreateParentAccountDto } from './dto/create-parent-account.dto';
import { AddParentStudentsDto } from './dto/add-parent-students.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UsersService } from './users.service';

type AuthenticatedRequest = {
  user: { userId: string };
};

@Controller('users')
@ApiTags('Users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Đăng ký tài khoản học viên' })
  register(@Body() dto: RegisterUserDto) {
    return this.usersService.register(dto);
  }

  @Patch('me/password')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đổi mật khẩu tài khoản hiện tại' })
  changeMyPassword(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(request.user.userId, dto);
  }

  @Patch('me')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật hồ sơ cá nhân của tài khoản hiện tại' })
  updateMyProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateMyProfileDto,
  ) {
    return this.usersService.updateMyProfile(request.user.userId, dto);
  }

  @Get('teachers')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Liệt kê giáo viên đang hoạt động' })
  findActiveTeachers() {
    return this.usersService.findActiveTeachers();
  }

  @Get('students')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Liệt kê học viên đang hoạt động' })
  findActiveStudents() {
    return this.usersService.findActiveStudents();
  }

  @Post('teachers')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo tài khoản giáo viên' })
  createTeacher(@Body() dto: RegisterUserDto) {
    return this.usersService.createTeacher(dto);
  }

  @Post('parents')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo tài khoản phụ huynh' })
  createParentAccount(@Body() dto: CreateParentAccountDto) {
    return this.usersService.createParentAccount(dto);
  }

  @Get('parents')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Liệt kê phụ huynh đang hoạt động' })
  findActiveParents() {
    return this.usersService.findActiveParents();
  }

  @Post('parents/:parentId/students')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Liên kết học viên với tài khoản phụ huynh' })
  linkStudentsToParent(
    @Param('parentId') parentId: string,
    @Body() dto: AddParentStudentsDto,
  ) {
    return this.usersService.linkStudentsToParent(parentId, dto.studentIds);
  }
}
