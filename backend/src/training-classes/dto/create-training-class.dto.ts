import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { LEXIS_CENTER_CONFIG } from '../../common/center.config';

export class WeeklyScheduleSlotDto {
  @ApiProperty({ example: 1, description: 'Thứ trong tuần: 1 là thứ Hai, 7 là Chủ nhật' })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4, 5, 6, 7])
  weekday!: number;

  @ApiProperty({ example: '18:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime!: string;

  @ApiProperty({ example: '19:30' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime!: string;
}

export class CreateTrainingClassDto {
  @ApiProperty({ example: 'ENG-A1-2026-01', description: 'Mã lớp học' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Lớp giao tiếp A1 - buổi tối' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ example: 'ID khóa học lấy từ GET /courses' })
  @IsString()
  @IsNotEmpty()
  courseId!: string;

  @ApiProperty({ example: '2026-11-01T00:00:00.000Z' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2027-01-24T00:00:00.000Z' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({
    example: 20,
    default: 20,
    maximum: LEXIS_CENTER_CONFIG.maxClassCapacity,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LEXIS_CENTER_CONFIG.maxClassCapacity)
  capacity?: number;

  @ApiPropertyOptional({ example: 'ID tài khoản giáo viên, có thể để trống' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  teacherId?: string | null;

  @ApiPropertyOptional({ example: 2, description: 'Thứ trong tuần: 1 là thứ Hai, 7 là Chủ nhật' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4, 5, 6, 7])
  weekday?: number | null;

  @ApiPropertyOptional({ example: '18:00', description: 'Giờ bắt đầu theo giờ địa phương' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string | null;

  @ApiPropertyOptional({ example: '19:30', description: 'Giờ kết thúc theo giờ địa phương' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string | null;

  @ApiPropertyOptional({
    type: [WeeklyScheduleSlotDto],
    description: 'Danh sách nhiều buổi học định kỳ trong tuần (tùy chọn)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => WeeklyScheduleSlotDto)
  weeklySlots?: WeeklyScheduleSlotDto[];

  @ApiPropertyOptional({ example: 'Phòng A2' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  roomName?: string | null;

  @ApiPropertyOptional({ example: 'ID phòng học lấy từ GET /rooms/managed' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  roomId?: string | null;
}
