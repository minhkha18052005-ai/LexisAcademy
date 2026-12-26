import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateLearningAssignmentDto } from './dto/create-learning-assignment.dto';
import { CreateLearningQuestionDto } from './dto/create-learning-question.dto';
import { CreateLearningQuizDto } from './dto/create-learning-quiz.dto';
import { CreateLearningMaterialDto } from './dto/create-learning-material.dto';
import { SaveLearningQuizAnswerDto } from './dto/save-learning-quiz-answer.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { LearningActor, LearningService } from './learning.service';
import { LearningFilesService } from './learning-files.service';

type AuthenticatedRequest = { user?: Partial<LearningActor> };
type UploadedLearningFile = { originalname: string; size: number; buffer: Buffer };

const uploadInterceptor = (fieldName: string) => FileInterceptor(fieldName, {
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});

@ApiTags('Learning')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('learning')
export class LearningController {
  constructor(
    private readonly learningService: LearningService,
    private readonly files: LearningFilesService,
  ) {}

  @Get('teacher/classes')
  @ApiOperation({ summary: 'Giáo viên xem tài liệu, bài tập và bài nộp trong lớp được phân công' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  listTeacherClasses(@Req() request: AuthenticatedRequest) {
    return this.learningService.listTeacherClasses(this.getActor(request));
  }

  @Get('student')
  @ApiOperation({ summary: 'Học viên xem tài liệu, bài tập và bài nộp của mình' })
  @Roles(UserRole.STUDENT)
  listStudentLearning(@Req() request: AuthenticatedRequest) {
    return this.learningService.listStudentLearning(this.getActor(request).userId);
  }

  @Get('student/program-progress')
  @ApiOperation({ summary: 'Học viên xem tổng hợp tiến độ học tập theo chương trình đào tạo' })
  @Roles(UserRole.STUDENT)
  listStudentProgramProgress(@Req() request: AuthenticatedRequest) {
    return this.learningService.listStudentProgramProgress(this.getActor(request).userId);
  }

  @Get('parent/children')
  @ApiOperation({ summary: 'Phụ huynh xem trạng thái học liệu và bài tập của con đã liên kết' })
  @Roles(UserRole.PARENT)
  listParentLearning(@Req() request: AuthenticatedRequest) {
    return this.learningService.listParentLearning(this.getActor(request).userId);
  }

  @Get('parent/children/program-progress')
  @ApiOperation({ summary: 'Phụ huynh xem tổng hợp tiến độ học tập theo chương trình của con đã liên kết' })
  @Roles(UserRole.PARENT)
  listParentProgramProgress(@Req() request: AuthenticatedRequest) {
    return this.learningService.listParentProgramProgress(this.getActor(request).userId);
  }

  @Get('certificates/eligible')
  @ApiOperation({ summary: 'Liệt kê ghi danh thuộc lớp hoàn thành để cấp chứng nhận nội bộ' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  listEligibleCertificates(@Req() request: AuthenticatedRequest) {
    return this.learningService.listEligibleCertificates(this.getActor(request));
  }

  @Post('enrollments/:enrollmentId/certificate')
  @ApiOperation({ summary: 'Cấp hoặc trả lại chứng nhận nội bộ đã cấp cho ghi danh của lớp hoàn thành' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  issueCertificate(
    @Param('enrollmentId') enrollmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.issueCertificate(enrollmentId, this.getActor(request));
  }

  @Get('certificates/student')
  @ApiOperation({ summary: 'Học viên xem chứng nhận của các ghi danh thuộc mình' })
  @Roles(UserRole.STUDENT)
  listStudentCertificates(@Req() request: AuthenticatedRequest) {
    return this.learningService.listStudentCertificates(this.getActor(request).userId);
  }

  @Get('certificates/parent/children')
  @ApiOperation({ summary: 'Phụ huynh xem chứng nhận của học viên đã liên kết' })
  @Roles(UserRole.PARENT)
  listParentCertificates(@Req() request: AuthenticatedRequest) {
    return this.learningService.listParentCertificates(this.getActor(request).userId);
  }

  @Get('classes/:classId/questions')
  @ApiOperation({ summary: 'Giáo viên xem ngân hàng câu hỏi của lớp được phân công' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  listQuestionBank(@Param('classId') classId: string, @Req() request: AuthenticatedRequest) {
    return this.learningService.listQuestionBank(classId, this.getActor(request));
  }

  @Post('classes/:classId/questions')
  @ApiOperation({ summary: 'Thêm câu hỏi trắc nghiệm vào ngân hàng riêng của lớp' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  createQuestion(
    @Param('classId') classId: string,
    @Body() dto: CreateLearningQuestionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.createQuestion(classId, this.getActor(request), dto);
  }

  @Post('classes/:classId/quizzes')
  @ApiOperation({ summary: 'Tạo bài kiểm tra trắc nghiệm từ câu hỏi trong ngân hàng của lớp' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  createQuiz(
    @Param('classId') classId: string,
    @Body() dto: CreateLearningQuizDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.createQuiz(classId, this.getActor(request), dto);
  }

  @Patch('quizzes/:quizId/publish')
  @ApiOperation({ summary: 'Công bố bài kiểm tra cho học viên của lớp' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  publishQuiz(@Param('quizId') quizId: string, @Req() request: AuthenticatedRequest) {
    return this.learningService.publishQuiz(quizId, this.getActor(request));
  }

  @Patch('quizzes/:quizId/publish-results')
  @ApiOperation({ summary: 'Công bố điểm trắc nghiệm đã tự động chấm' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  publishQuizResults(@Param('quizId') quizId: string, @Req() request: AuthenticatedRequest) {
    return this.learningService.publishQuizResults(quizId, this.getActor(request));
  }

  @Post('quizzes/:quizId/attempts')
  @ApiOperation({ summary: 'Học viên bắt đầu hoặc tiếp tục lượt làm bài; đáp án đúng không được trả về' })
  @Roles(UserRole.STUDENT)
  startQuizAttempt(@Param('quizId') quizId: string, @Req() request: AuthenticatedRequest) {
    return this.learningService.startQuizAttempt(quizId, this.getActor(request).userId);
  }

  @Patch('quiz-attempts/:attemptId/questions/:questionId')
  @ApiOperation({ summary: 'Lưu lựa chọn của học viên cho một câu hỏi trong lượt làm bài của chính mình' })
  @Roles(UserRole.STUDENT)
  saveQuizAnswer(
    @Param('attemptId') attemptId: string,
    @Param('questionId') questionId: string,
    @Body() dto: SaveLearningQuizAnswerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.saveQuizAnswer(attemptId, questionId, this.getActor(request).userId, dto);
  }

  @Post('quiz-attempts/:attemptId/submit')
  @ApiOperation({ summary: 'Nộp và tự động chấm một lượt kiểm tra trắc nghiệm ở backend' })
  @Roles(UserRole.STUDENT)
  submitQuizAttempt(@Param('attemptId') attemptId: string, @Req() request: AuthenticatedRequest) {
    return this.learningService.submitQuizAttempt(attemptId, this.getActor(request).userId);
  }

  @Post('classes/:classId/materials')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['title', 'file'], properties: {
    title: { type: 'string', maxLength: 160 },
    description: { type: 'string', maxLength: 4000 },
    file: { type: 'string', format: 'binary' },
  } } })
  @ApiOperation({ summary: 'Giáo viên đăng tài liệu cho lớp được phân công' })
  @UseInterceptors(uploadInterceptor('file'))
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  async createMaterial(
    @Param('classId') classId: string,
    @Body() dto: CreateLearningMaterialDto,
    @UploadedFile() file: UploadedLearningFile | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const storedFile = await this.files.store(file);
    return this.learningService.createMaterial(classId, this.getActor(request), dto, storedFile);
  }

  @Delete('materials/:materialId')
  @ApiOperation({ summary: 'Xóa tài liệu học tập trong lớp được phân công' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  deleteMaterial(
    @Param('materialId') materialId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.deleteMaterial(materialId, this.getActor(request));
  }

  @Post('classes/:classId/assignments')
  @ApiOperation({ summary: 'Giáo viên tạo bài tập và đầu điểm liên kết trong lớp được phân công' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  createAssignment(
    @Param('classId') classId: string,
    @Body() dto: CreateLearningAssignmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.createAssignment(classId, this.getActor(request), dto);
  }

  @Delete('assignments/:assignmentId')
  @ApiOperation({ summary: 'Xóa bài tập khi chưa có học viên nộp bài' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  deleteAssignment(
    @Param('assignmentId') assignmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.deleteAssignment(assignmentId, this.getActor(request));
  }

  @Patch('assignments/:assignmentId/publish')
  @ApiOperation({ summary: 'Công bố bản nháp bài tập cho học viên của lớp' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  publishAssignment(
    @Param('assignmentId') assignmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.publishAssignment(assignmentId, this.getActor(request));
  }

  @Patch('assignments/:assignmentId/publish-results')
  @ApiOperation({ summary: 'Công bố điểm bài tập cho học viên và phụ huynh được liên kết' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
  publishAssignmentResults(
    @Param('assignmentId') assignmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.learningService.publishAssignmentResults(assignmentId, this.getActor(request));
  }

  @Post('assignments/:assignmentId/submissions')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: {
    content: { type: 'string', maxLength: 20000 },
    file: { type: 'string', format: 'binary' },
  } } })
  @ApiOperation({ summary: 'Học viên nộp hoặc nộp lại bài tập; mỗi lần nộp được lưu riêng' })
  @UseInterceptors(uploadInterceptor('file'))
  @Roles(UserRole.STUDENT)
  async submitAssignment(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: SubmitAssignmentDto,
    @UploadedFile() file: UploadedLearningFile | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const actor = this.getActor(request);
    const storedFile = file ? await this.files.store(file) : undefined;
    return this.learningService.submitAssignment(assignmentId, actor.userId, dto, storedFile);
  }

  @Get('materials/:materialId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  @ApiOperation({ summary: 'Tải tài liệu sau khi kiểm tra quyền lớp và quan hệ phụ huynh-học viên' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER, UserRole.STUDENT, UserRole.PARENT)
  async downloadMaterial(
    @Param('materialId') materialId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.toDownload(await this.learningService.getMaterialFile(materialId, this.getActor(request)));
  }

  @Get('submissions/:submissionId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  @ApiOperation({ summary: 'Tải tệp bài nộp theo quyền lớp và quyền sở hữu' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER, UserRole.STUDENT, UserRole.PARENT)
  async downloadSubmission(
    @Param('submissionId') submissionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.toDownload(await this.learningService.getSubmissionFile(submissionId, this.getActor(request)));
  }

  private toDownload(file: { buffer: Buffer; filename: string; mimeType: string; fileSize: number }) {
    const encodedFilename = encodeURIComponent(file.filename).replace(/['()]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    return new StreamableFile(file.buffer, {
      type: file.mimeType || 'application/octet-stream',
      disposition: `attachment; filename*=UTF-8''${encodedFilename}`,
      length: file.buffer.length,
    });
  }

  private getActor(request: AuthenticatedRequest): LearningActor {
    const user = request.user;
    if (!user?.userId || !user.role) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    }
    return { userId: user.userId, role: user.role };
  }
}
