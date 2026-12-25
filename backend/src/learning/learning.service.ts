import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import {
  AttendanceStatus,
  ClassSessionStatus,
  ClassSessionType,
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  QuizAttemptStatus,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLearningAssignmentDto } from './dto/create-learning-assignment.dto';
import { CreateLearningQuestionDto } from './dto/create-learning-question.dto';
import { CreateLearningQuizDto } from './dto/create-learning-quiz.dto';
import { CreateLearningMaterialDto } from './dto/create-learning-material.dto';
import { SaveLearningQuizAnswerDto } from './dto/save-learning-quiz-answer.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { LearningFilesService, StoredLearningFile } from './learning-files.service';

export type LearningActor = { userId: string; role: UserRole };

const activeEnrollmentStatuses = {
  in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED],
};
const learnerContentStatuses = {
  in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED, EnrollmentStatus.TRANSFERRED],
};

const materialSummarySelect = {
  id: true,
  title: true,
  description: true,
  originalFilename: true,
  mimeType: true,
  fileSize: true,
  isPublished: true,
  createdAt: true,
} as const;

const submissionSummarySelect = {
  id: true,
  assignmentId: true,
  enrollmentId: true,
  attemptNumber: true,
  content: true,
  originalFilename: true,
  mimeType: true,
  fileSize: true,
  submittedAt: true,
} as const;

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: LearningFilesService,
    private readonly notifications: NotificationsService,
  ) {}

  async listTeacherClasses(actor: LearningActor) {
    const classes = await this.prisma.trainingClass.findMany({
      where: this.manageClassFilter(actor),
      orderBy: [{ startDate: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        course: { select: { code: true, name: true } },
        enrollments: {
          where: { status: activeEnrollmentStatuses },
          orderBy: { student: { fullName: 'asc' } },
          select: { id: true, student: { select: { id: true, fullName: true, email: true } } },
        },
        learningMaterials: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: materialSummarySelect },
        learningQuestions: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, prompt: true, options: true, correctOptionIndex: true, createdAt: true },
        },
        learningQuizzes: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            assessmentId: true,
            title: true,
            description: true,
            opensAt: true,
            dueAt: true,
            durationMinutes: true,
            attemptLimit: true,
            isPublished: true,
            publishedAt: true,
            createdAt: true,
            assessment: { select: { maxScore: true, weight: true, resultsPublished: true } },
            questions: {
              orderBy: { position: 'asc' },
              select: {
                position: true,
                points: true,
                question: { select: { id: true, prompt: true, options: true, correctOptionIndex: true } },
              },
            },
            attempts: {
              orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
              select: {
                id: true,
                enrollmentId: true,
                attemptNumber: true,
                status: true,
                startedAt: true,
                expiresAt: true,
                submittedAt: true,
                score: true,
                enrollment: { select: { student: { select: { id: true, fullName: true, email: true } } } },
                answers: {
                  orderBy: { position: 'asc' },
                  select: {
                    questionId: true,
                    promptSnapshot: true,
                    optionsSnapshot: true,
                    correctOptionIndex: true,
                    selectedOptionIndex: true,
                    pointsPossible: true,
                    pointsAwarded: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (classes.length === 0) return [];

    const classIds = classes.map(({ id }) => id);
    const assignments = await this.prisma.learningAssignment.findMany({
      where: { trainingClassId: { in: classIds } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        trainingClassId: true,
        assessmentId: true,
        title: true,
        description: true,
        dueAt: true,
        isPublished: true,
        publishedAt: true,
        createdAt: true,
        assessment: { select: { maxScore: true, weight: true, resultsPublished: true } },
      },
    });
    const assignmentIds = assignments.map(({ id }) => id);
    const assessmentIds = assignments.map(({ assessmentId }) => assessmentId);
    const [submissions, results] = assignmentIds.length === 0
      ? [[], []]
      : await Promise.all([
          this.prisma.assignmentSubmission.findMany({
            where: {
              assignmentId: { in: assignmentIds },
              enrollment: {
                trainingClassId: { in: classIds },
                status: activeEnrollmentStatuses,
              },
            },
            orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
            select: {
              ...submissionSummarySelect,
              enrollment: {
                select: {
                  trainingClassId: true,
                  student: { select: { id: true, fullName: true, email: true } },
                },
              },
            },
          }),
          this.prisma.assessmentResult.findMany({
            where: {
              assessmentId: { in: assessmentIds },
              enrollment: {
                trainingClassId: { in: classIds },
                status: activeEnrollmentStatuses,
              },
            },
            select: {
              id: true,
              assessmentId: true,
              enrollmentId: true,
              score: true,
              feedback: true,
              updatedAt: true,
            },
          }),
        ]);

    const assignmentClass = new Map(assignments.map((assignment) => [assignment.id, assignment.trainingClassId]));
    const resultByKey = new Map(results.map((result) => [`${result.assessmentId}:${result.enrollmentId}`, result]));
    const submissionsByAssignment = new Map<string, typeof submissions>();
    for (const submission of submissions) {
      if (assignmentClass.get(submission.assignmentId) !== submission.enrollment.trainingClassId) continue;
      const existing = submissionsByAssignment.get(submission.assignmentId) ?? [];
      existing.push(submission);
      submissionsByAssignment.set(submission.assignmentId, existing);
    }

    return classes.map(({ learningMaterials, learningQuestions, learningQuizzes, ...trainingClass }) => ({
      ...trainingClass,
      materials: learningMaterials,
      questionBank: learningQuestions,
      quizzes: learningQuizzes,
      assignments: assignments
        .filter((assignment) => assignment.trainingClassId === trainingClass.id)
        .map((assignment) => ({
          ...assignment,
          submissions: (submissionsByAssignment.get(assignment.id) ?? []).map((submission) => ({
            ...submission,
            late: Boolean(assignment.dueAt && submission.submittedAt > assignment.dueAt),
            grade: resultByKey.get(`${assignment.assessmentId}:${submission.enrollmentId}`) ?? null,
          })),
        })),
    }));
  }

  async listStudentLearning(studentId: string) {
    return this.listLearnerLearning([studentId], false).then((items) => items[0]?.classes ?? []);
  }

  async listStudentProgramProgress(studentId: string) {
    const classes = await this.listStudentLearning(studentId);
    return this.summarizeProgramProgress(classes);
  }

  async listParentLearning(parentId: string) {
    const links = await this.prisma.parentStudent.findMany({
      where: { parentId },
      orderBy: { student: { fullName: 'asc' } },
      select: { student: { select: { id: true, fullName: true } } },
    });
    const learners = await this.listLearnerLearning(links.map(({ student }) => student.id), true);
    const byStudent = new Map(learners.map((learner) => [learner.studentId, learner]));
    return links.map(({ student }) => ({
      student,
      classes: byStudent.get(student.id)?.classes ?? [],
    }));
  }

  async listParentProgramProgress(parentId: string) {
    const children = await this.listParentLearning(parentId);
    return children.map(({ student, classes }) => ({
      student,
      programs: this.summarizeProgramProgress(classes),
    }));
  }

  summarizeProgramProgress(
    classes: Array<{
      enrollmentId: string;
      status: EnrollmentStatus;
      certificate?: { id: string; verificationCode: string; issuedAt: Date } | null;
      trainingClass: {
        id: string;
        code: string;
        name: string;
        course: {
          code: string;
          name: string;
          program?: { id: string; code: string; name: string } | null;
        };
      };
      progress: {
        attendance: {
          markedSessions: number;
          attendedSessions: number;
          lateSessions: number;
          absentSessions: number;
          excusedSessions: number;
          attendanceRatePercent: number | null;
        };
        assignments: { publishedCount: number; submittedCount: number };
        quizzes: { publishedCount: number; submittedCount: number };
        publishedGradeCount: number;
      };
    }>,
  ) {
    const groups = new Map<
      string,
      {
        programId: string | null;
        programCode: string | null;
        programName: string;
        totalClasses: number;
        completedClasses: number;
        certificateCount: number;
        attendance: {
          markedSessions: number;
          attendedSessions: number;
          lateSessions: number;
          absentSessions: number;
          excusedSessions: number;
          attendanceRatePercent: number | null;
        };
        assignments: { publishedCount: number; submittedCount: number };
        quizzes: { publishedCount: number; submittedCount: number };
        publishedGradeCount: number;
        classes: Array<{
          enrollmentId: string;
          classCode: string;
          className: string;
          courseCode: string;
          courseName: string;
          status: EnrollmentStatus;
          hasCertificate: boolean;
        }>;
      }
    >();

    for (const item of classes) {
      const program = item.trainingClass.course.program ?? null;
      const key = program ? program.id : '__unassigned__';
      let bucket = groups.get(key);
      if (!bucket) {
        bucket = {
          programId: program?.id ?? null,
          programCode: program?.code ?? null,
          programName: program?.name ?? 'Khóa học độc lập',
          totalClasses: 0,
          completedClasses: 0,
          certificateCount: 0,
          attendance: {
            markedSessions: 0,
            attendedSessions: 0,
            lateSessions: 0,
            absentSessions: 0,
            excusedSessions: 0,
            attendanceRatePercent: null,
          },
          assignments: { publishedCount: 0, submittedCount: 0 },
          quizzes: { publishedCount: 0, submittedCount: 0 },
          publishedGradeCount: 0,
          classes: [],
        };
        groups.set(key, bucket);
      }

      bucket.totalClasses += 1;
      if (item.status === EnrollmentStatus.COMPLETED) bucket.completedClasses += 1;
      const hasCertificate = Boolean(item.certificate);
      if (hasCertificate) bucket.certificateCount += 1;
      bucket.attendance.markedSessions += item.progress.attendance.markedSessions;
      bucket.attendance.attendedSessions += item.progress.attendance.attendedSessions;
      bucket.attendance.lateSessions += item.progress.attendance.lateSessions;
      bucket.attendance.absentSessions += item.progress.attendance.absentSessions;
      bucket.attendance.excusedSessions += item.progress.attendance.excusedSessions;
      bucket.assignments.publishedCount += item.progress.assignments.publishedCount;
      bucket.assignments.submittedCount += item.progress.assignments.submittedCount;
      bucket.quizzes.publishedCount += item.progress.quizzes.publishedCount;
      bucket.quizzes.submittedCount += item.progress.quizzes.submittedCount;
      bucket.publishedGradeCount += item.progress.publishedGradeCount;
      bucket.classes.push({
        enrollmentId: item.enrollmentId,
        classCode: item.trainingClass.code,
        className: item.trainingClass.name,
        courseCode: item.trainingClass.course.code,
        courseName: item.trainingClass.course.name,
        status: item.status,
        hasCertificate,
      });
    }

    return [...groups.values()].map((bucket) => ({
      ...bucket,
      attendance: {
        ...bucket.attendance,
        attendanceRatePercent:
          bucket.attendance.markedSessions > 0
            ? Math.round((bucket.attendance.attendedSessions / bucket.attendance.markedSessions) * 100)
            : null,
      },
    }));
  }

  async listEligibleCertificates(actor: LearningActor) {
    this.assertCertificateStaff(actor);
    return this.prisma.enrollment.findMany({
      where: {
        status: activeEnrollmentStatuses,
        trainingClass: { status: TrainingClassStatus.COMPLETED },
      },
      orderBy: [
        { trainingClass: { endDate: 'desc' } },
        { student: { fullName: 'asc' } },
      ],
      select: {
        id: true,
        student: { select: { id: true, fullName: true } },
        trainingClass: {
          select: {
            code: true,
            name: true,
            endDate: true,
            course: { select: { code: true, name: true } },
          },
        },
        certificate: { select: { verificationCode: true, issuedAt: true } },
      },
    });
  }

  async issueCertificate(enrollmentId: string, actor: LearningActor) {
    this.assertCertificateStaff(actor);
    return this.withSerializableRetry(async (transaction) => {
      const enrollment = await transaction.enrollment.findFirst({
        where: {
          id: enrollmentId,
          status: activeEnrollmentStatuses,
          trainingClass: { status: TrainingClassStatus.COMPLETED },
        },
        select: { id: true },
      });
      if (!enrollment) {
        throw new NotFoundException('Chỉ có thể cấp chứng nhận cho ghi danh thuộc lớp đã hoàn thành');
      }

      return transaction.learningCertificate.upsert({
        where: { enrollmentId },
        create: {
          enrollmentId,
          verificationCode: randomBytes(18).toString('hex'),
          issuedById: actor.userId,
        },
        update: {},
        select: {
          id: true,
          verificationCode: true,
          issuedAt: true,
          enrollment: {
            select: {
              student: { select: { fullName: true } },
              trainingClass: {
                select: {
                  code: true,
                  name: true,
                  endDate: true,
                  course: { select: { code: true, name: true } },
                },
              },
            },
          },
        },
      });
    });
  }

  async listStudentCertificates(studentId: string) {
    return this.prisma.learningCertificate.findMany({
      where: { enrollment: { studentId } },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        verificationCode: true,
        issuedAt: true,
        enrollment: {
          select: {
            trainingClass: {
              select: {
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  async listParentCertificates(parentId: string) {
    return this.prisma.learningCertificate.findMany({
      where: {
        enrollment: { student: { studentParentLinks: { some: { parentId } } } },
      },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        verificationCode: true,
        issuedAt: true,
        enrollment: {
          select: {
            student: { select: { fullName: true } },
            trainingClass: {
              select: {
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  async verifyCertificate(verificationCode: string) {
    const trimmed = verificationCode.trim();
    const isHexCode = /^[a-f0-9]{36}$/i.test(trimmed);
    const isLexCode = /^LEX-\d{4}-\d{4,8}$/i.test(trimmed);
    if (!isHexCode && !isLexCode) {
      throw new NotFoundException('Không tìm thấy chứng nhận');
    }
    const normalizedCode = isLexCode ? trimmed.toUpperCase() : trimmed.toLowerCase();
    const certificate = await this.prisma.learningCertificate.findUnique({
      where: { verificationCode: normalizedCode },
      select: {
        verificationCode: true,
        issuedAt: true,
        enrollment: {
          select: {
            student: { select: { fullName: true } },
            trainingClass: {
              select: {
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });
    if (!certificate) throw new NotFoundException('Không tìm thấy chứng nhận');
    return { valid: true as const, certificate };
  }

  private assertCertificateStaff(actor: LearningActor) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Chỉ quản trị viên hoặc nhân viên đào tạo được quản lý chứng nhận');
    }
  }

  async listQuestionBank(classId: string, actor: LearningActor) {
    const trainingClass = await this.prisma.trainingClass.findFirst({
      where: { id: classId, ...this.manageClassFilter(actor) },
      select: { id: true },
    });
    if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp được phân công');
    return this.prisma.learningQuestion.findMany({
      where: { trainingClassId: classId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, prompt: true, options: true, correctOptionIndex: true, createdAt: true },
    });
  }

  async createQuestion(classId: string, actor: LearningActor, dto: CreateLearningQuestionDto) {
    const prompt = dto.prompt.trim();
    const options = dto.options.map((option) => option.trim());
    if (!prompt || options.some((option) => !option)) throw new BadRequestException('Câu hỏi và các lựa chọn không được để trống');
    if (new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) {
      throw new BadRequestException('Các lựa chọn trong câu hỏi không được trùng nhau');
    }
    if (dto.correctOptionIndex >= options.length) throw new BadRequestException('Đáp án đúng không thuộc danh sách lựa chọn');

    const trainingClass = await this.prisma.trainingClass.findFirst({
      where: { id: classId, ...this.manageClassFilter(actor), status: { not: TrainingClassStatus.CANCELLED } },
      select: { id: true },
    });
    if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp được phân công');
    return this.prisma.learningQuestion.create({
      data: { trainingClassId: classId, prompt, options, correctOptionIndex: dto.correctOptionIndex, createdById: actor.userId },
      select: { id: true, prompt: true, options: true, correctOptionIndex: true, createdAt: true },
    });
  }

  async createQuiz(classId: string, actor: LearningActor, dto: CreateLearningQuizDto) {
    const title = dto.title.trim();
    const opensAt = dto.opensAt ? new Date(dto.opensAt) : null;
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    const questionIds = dto.questions.map(({ questionId }) => questionId);
    if (!title) throw new BadRequestException('Tên bài kiểm tra không được để trống');
    if (new Set(questionIds).size !== questionIds.length) throw new BadRequestException('Không gửi lặp câu hỏi trong bài kiểm tra');
    if (opensAt && dueAt && dueAt <= opensAt) throw new BadRequestException('Hạn làm bài phải sau thời điểm mở bài kiểm tra');
    const maxScore = dto.questions.reduce((total, question) => total + question.points, 0);
    if (maxScore > 10000) throw new BadRequestException('Tổng điểm bài kiểm tra không được vượt quá 10.000');

    const quiz = await this.withSerializableRetry(async (transaction) => {
      const trainingClass = await transaction.trainingClass.findFirst({
        where: {
          id: classId,
          ...this.manageClassFilter(actor),
          status: { notIn: [TrainingClassStatus.CANCELLED, TrainingClassStatus.COMPLETED] },
        },
        select: { id: true },
      });
      if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp đang được phân công');
      const questions = await transaction.learningQuestion.findMany({
        where: { id: { in: questionIds }, trainingClassId: classId },
        select: { id: true },
      });
      if (questions.length !== questionIds.length) {
        throw new BadRequestException('Bài kiểm tra chỉ được dùng câu hỏi thuộc ngân hàng của lớp này');
      }
      const assessment = await transaction.classAssessment.create({
        data: {
          trainingClassId: classId,
          title,
          description: dto.description?.trim() || null,
          maxScore,
          weight: dto.weight ?? 1,
          resultsPublished: false,
          createdById: actor.userId,
        },
        select: { id: true },
      });
      return transaction.learningQuiz.create({
        data: {
          trainingClassId: classId,
          assessmentId: assessment.id,
          title,
          description: dto.description?.trim() || null,
          opensAt,
          dueAt,
          durationMinutes: dto.durationMinutes,
          attemptLimit: dto.attemptLimit ?? 1,
          createdById: actor.userId,
          questions: {
            create: dto.questions.map((question, index) => ({
              position: index + 1,
              points: question.points,
              question: { connect: { id: question.questionId } },
            })),
          },
        },
        select: {
          id: true,
          assessmentId: true,
          trainingClassId: true,
          title: true,
          description: true,
          opensAt: true,
          dueAt: true,
          durationMinutes: true,
          attemptLimit: true,
          isPublished: true,
          publishedAt: true,
          assessment: { select: { maxScore: true, weight: true, resultsPublished: true } },
          questions: { orderBy: { position: 'asc' }, select: { questionId: true, position: true, points: true } },
        },
      });
    });
    return quiz;
  }

  async publishQuiz(quizId: string, actor: LearningActor) {
    const quiz = await this.prisma.learningQuiz.findFirst({
      where: { id: quizId, trainingClass: this.manageClassFilter(actor) },
      select: { id: true, trainingClassId: true, title: true, isPublished: true, _count: { select: { questions: true } } },
    });
    if (!quiz) throw new NotFoundException('Không tìm thấy bài kiểm tra thuộc lớp được quản lý');
    if (quiz._count.questions < 2) throw new BadRequestException('Bài kiểm tra cần ít nhất hai câu hỏi');
    if (quiz.isPublished) return { id: quiz.id, isPublished: true };
    await this.prisma.learningQuiz.update({
      where: { id: quizId },
      data: { isPublished: true, publishedAt: new Date() },
    });
    await this.notifyQuizClass(quiz.trainingClassId, quiz.id, quiz.title);
    return { id: quiz.id, isPublished: true };
  }

  async publishQuizResults(quizId: string, actor: LearningActor) {
    const quiz = await this.prisma.learningQuiz.findFirst({
      where: { id: quizId, trainingClass: this.manageClassFilter(actor) },
      select: {
        id: true,
        trainingClassId: true,
        title: true,
        assessmentId: true,
        assessment: { select: { resultsPublished: true } },
      },
    });
    if (!quiz) throw new NotFoundException('Không tìm thấy bài kiểm tra thuộc lớp được quản lý');
    if (quiz.assessment.resultsPublished) return { id: quiz.id, resultsPublished: true };
    const resultCount = await this.prisma.assessmentResult.count({ where: { assessmentId: quiz.assessmentId } });
    if (resultCount === 0) throw new BadRequestException('Chưa có kết quả để công bố');
    await this.prisma.classAssessment.update({ where: { id: quiz.assessmentId }, data: { resultsPublished: true } });
    const enrollments = await this.prisma.enrollment.findMany({
      where: { trainingClassId: quiz.trainingClassId, status: activeEnrollmentStatuses },
      select: { studentId: true },
    });
    for (const { studentId } of enrollments) {
      await this.notifications.notifyStudentAndParents(studentId, {
        type: NotificationType.GRADE_UPDATED,
        sourceType: NotificationSource.GRADE,
        sourceId: quiz.assessmentId,
        dedupeKey: `quiz-results-published:${quiz.id}`,
        title: 'Kết quả kiểm tra đã được công bố',
        message: `Giáo viên đã công bố kết quả bài “${quiz.title}”.`,
        hrefByRole: { [UserRole.STUDENT]: '#student-learning', [UserRole.PARENT]: '#parent-learning' },
      });
    }
    return { id: quiz.id, resultsPublished: true };
  }

  async startQuizAttempt(quizId: string, studentId: string) {
    return this.withSerializableRetry(async (transaction) => {
      const quiz = await transaction.learningQuiz.findFirst({
        where: { id: quizId, isPublished: true },
        select: {
          id: true,
          trainingClassId: true,
          title: true,
          dueAt: true,
          opensAt: true,
          durationMinutes: true,
          attemptLimit: true,
          assessment: { select: { maxScore: true, resultsPublished: true } },
          questions: {
            orderBy: { position: 'asc' },
            select: {
              points: true,
              question: { select: { id: true, prompt: true, options: true, correctOptionIndex: true } },
            },
          },
        },
      });
      if (!quiz) throw new NotFoundException('Không tìm thấy bài kiểm tra đang được công bố');
      const enrollment = await transaction.enrollment.findFirst({
        where: { studentId, trainingClassId: quiz.trainingClassId, status: activeEnrollmentStatuses },
        select: { id: true },
      });
      if (!enrollment) throw new NotFoundException('Bạn không có ghi danh đang học trong lớp này');
      const now = new Date();
      if (quiz.opensAt && now < quiz.opensAt) throw new BadRequestException('Bài kiểm tra chưa đến thời gian mở');

      const current = await transaction.learningQuizAttempt.findFirst({
        where: { quizId, enrollmentId: enrollment.id, status: QuizAttemptStatus.IN_PROGRESS },
        orderBy: { attemptNumber: 'desc' },
        include: { answers: { orderBy: { position: 'asc' } } },
      });
      let expiredAttempt: Awaited<ReturnType<LearningService['finalizeQuizAttempt']>> | null = null;
      if (current) {
        const deadline = quiz.dueAt && quiz.dueAt < current.expiresAt ? quiz.dueAt : current.expiresAt;
        if (now < deadline) return this.quizAttemptView(current, false);
        expiredAttempt = await this.finalizeQuizAttempt(transaction, current.id, QuizAttemptStatus.EXPIRED, deadline);
        if (quiz.dueAt && now >= quiz.dueAt) return this.quizAttemptView(expiredAttempt, quiz.assessment.resultsPublished);
      }
      if (quiz.dueAt && now >= quiz.dueAt) throw new ConflictException('Đã hết hạn làm bài kiểm tra');

      const attemptCount = await transaction.learningQuizAttempt.count({ where: { quizId, enrollmentId: enrollment.id } });
      if (attemptCount >= quiz.attemptLimit) {
        if (expiredAttempt) return this.quizAttemptView(expiredAttempt, quiz.assessment.resultsPublished);
        throw new ConflictException('Bạn đã sử dụng hết lượt làm bài kiểm tra');
      }
      const expiresAt = new Date(now.getTime() + quiz.durationMinutes * 60_000);
      const attempt = await transaction.learningQuizAttempt.create({
        data: {
          quizId,
          enrollmentId: enrollment.id,
          attemptNumber: attemptCount + 1,
          expiresAt: quiz.dueAt && quiz.dueAt < expiresAt ? quiz.dueAt : expiresAt,
          answers: {
            create: quiz.questions.map(({ points, question }, index) => {
              const options = Array.isArray(question.options)
                ? question.options.filter((option): option is string => typeof option === 'string')
                : [];
              if (options.length < 2) throw new BadRequestException('Một câu hỏi không còn các lựa chọn hợp lệ');
              return {
                promptSnapshot: question.prompt,
                optionsSnapshot: options,
                position: index + 1,
                correctOptionIndex: question.correctOptionIndex,
                pointsPossible: points,
                question: { connect: { id: question.id } },
              };
            }),
          },
        },
        include: { answers: { orderBy: { position: 'asc' } } },
      });
      return this.quizAttemptView(attempt, false);
    });
  }

  async saveQuizAnswer(attemptId: string, questionId: string, studentId: string, dto: SaveLearningQuizAnswerDto) {
    return this.withSerializableRetry(async (transaction) => {
      const attempt = await transaction.learningQuizAttempt.findFirst({
        where: { id: attemptId, enrollment: { studentId } },
        select: {
          id: true,
          status: true,
          expiresAt: true,
          quiz: { select: { dueAt: true } },
          answers: { where: { questionId }, select: { questionId: true, optionsSnapshot: true } },
        },
      });
      if (!attempt || attempt.answers.length === 0) throw new NotFoundException('Không tìm thấy lượt làm bài');
      if (attempt.status !== QuizAttemptStatus.IN_PROGRESS) throw new ConflictException('Lượt làm bài đã kết thúc');
      const deadline = attempt.quiz.dueAt && attempt.quiz.dueAt < attempt.expiresAt ? attempt.quiz.dueAt : attempt.expiresAt;
      if (new Date() >= deadline) throw new ConflictException('Đã hết thời gian; hãy nộp bài để chấm tự động');
      const options = Array.isArray(attempt.answers[0].optionsSnapshot) ? attempt.answers[0].optionsSnapshot : [];
      if (dto.selectedOptionIndex >= options.length) throw new BadRequestException('Lựa chọn không hợp lệ cho câu hỏi này');
      return transaction.learningQuizAttemptAnswer.update({
        where: { attemptId_questionId: { attemptId, questionId } },
        data: { selectedOptionIndex: dto.selectedOptionIndex },
        select: { questionId: true, selectedOptionIndex: true },
      });
    });
  }

  async submitQuizAttempt(attemptId: string, studentId: string) {
    const result = await this.withSerializableRetry(async (transaction) => {
      const attempt = await transaction.learningQuizAttempt.findFirst({
        where: { id: attemptId, enrollment: { studentId } },
        include: {
          answers: { orderBy: { position: 'asc' } },
          quiz: { select: { id: true, dueAt: true, assessmentId: true, assessment: { select: { resultsPublished: true } }, trainingClass: { select: { teacherId: true } } } },
          enrollment: { select: { id: true, studentId: true } },
        },
      });
      if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');
      if (attempt.status !== QuizAttemptStatus.IN_PROGRESS) {
        return { view: this.quizAttemptView(attempt, attempt.quiz.assessment.resultsPublished), teacherId: attempt.quiz.trainingClass.teacherId, changed: false };
      }
      const now = new Date();
      const deadline = attempt.quiz.dueAt && attempt.quiz.dueAt < attempt.expiresAt ? attempt.quiz.dueAt : attempt.expiresAt;
      const status = now >= deadline ? QuizAttemptStatus.EXPIRED : QuizAttemptStatus.SUBMITTED;
      const finalized = await this.finalizeQuizAttempt(transaction, attempt.id, status, status === QuizAttemptStatus.EXPIRED ? deadline : now);
      return {
        view: this.quizAttemptView(finalized, attempt.quiz.assessment.resultsPublished),
        teacherId: attempt.quiz.trainingClass.teacherId,
        changed: true,
      };
    });
    if (result.changed && result.teacherId) {
      await this.notifications.notifyUsers([result.teacherId], {
        type: NotificationType.QUIZ_SUBMITTED,
        sourceType: NotificationSource.LEARNING_CONTENT,
        sourceId: attemptId,
        dedupeKey: `quiz-attempt-submitted:${attemptId}`,
        title: 'Học viên đã hoàn thành bài kiểm tra',
        message: 'Có kết quả trắc nghiệm mới trong lớp được phân công.',
        hrefByRole: { [UserRole.TEACHER]: '#teacher-learning' },
      });
    }
    return result.view;
  }

  private async finalizeQuizAttempt(
    transaction: Prisma.TransactionClient,
    attemptId: string,
    status: typeof QuizAttemptStatus.SUBMITTED | typeof QuizAttemptStatus.EXPIRED,
    submittedAt: Date,
  ) {
    const attempt = await transaction.learningQuizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        quiz: { select: { assessmentId: true } },
        enrollment: { select: { id: true } },
      },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');
    if (attempt.status !== QuizAttemptStatus.IN_PROGRESS) return attempt;

    const score = attempt.answers.reduce((total, answer) =>
      total + (answer.selectedOptionIndex === answer.correctOptionIndex ? Number(answer.pointsPossible) : 0), 0);
    await Promise.all(attempt.answers.map((answer) =>
      transaction.learningQuizAttemptAnswer.update({
        where: { attemptId_questionId: { attemptId, questionId: answer.questionId } },
        data: { pointsAwarded: answer.selectedOptionIndex === answer.correctOptionIndex ? answer.pointsPossible : 0 },
      }),
    ));

    const previousScores = await transaction.learningQuizAttempt.findMany({
      where: { quizId: attempt.quizId, enrollmentId: attempt.enrollmentId, id: { not: attemptId }, score: { not: null } },
      select: { score: true },
    });
    const bestScore = Math.max(score, ...previousScores.map(({ score: value }) => Number(value ?? 0)));
    await transaction.assessmentResult.upsert({
      where: {
        assessmentId_enrollmentId: {
          assessmentId: attempt.quiz.assessmentId,
          enrollmentId: attempt.enrollmentId,
        },
      },
      create: {
        assessmentId: attempt.quiz.assessmentId,
        enrollmentId: attempt.enrollmentId,
        score: bestScore,
        feedback: `Tự động chấm trắc nghiệm; điểm cao nhất sau ${previousScores.length + 1} lượt làm.`,
      },
      update: {
        score: bestScore,
        feedback: `Tự động chấm trắc nghiệm; điểm cao nhất sau ${previousScores.length + 1} lượt làm.`,
        recordedById: null,
      },
    });
    return transaction.learningQuizAttempt.update({
      where: { id: attemptId },
      data: { status, submittedAt, score },
      include: { answers: { orderBy: { position: 'asc' } } },
    });
  }

  private quizAttemptView<T extends {
    id: string;
    attemptNumber: number;
    status: QuizAttemptStatus;
    startedAt: Date;
    expiresAt: Date;
    submittedAt: Date | null;
    score: unknown;
    answers: Array<{
      questionId: string;
      promptSnapshot: string;
      optionsSnapshot: Prisma.JsonValue;
      selectedOptionIndex: number | null;
      pointsPossible: unknown;
    }>;
  }>(attempt: T, resultsPublished: boolean) {
    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      score: resultsPublished && attempt.status !== QuizAttemptStatus.IN_PROGRESS && attempt.score !== null
        ? Number(attempt.score)
        : null,
      questions: attempt.answers.map((answer) => ({
        id: answer.questionId,
        prompt: answer.promptSnapshot,
        options: answer.optionsSnapshot,
        selectedOptionIndex: answer.selectedOptionIndex,
        pointsPossible: Number(answer.pointsPossible),
      })),
    };
  }

  async createMaterial(
    classId: string,
    actor: LearningActor,
    dto: CreateLearningMaterialDto,
    file: StoredLearningFile,
  ) {
    try {
      const trainingClass = await this.prisma.trainingClass.findFirst({
        where: {
          id: classId,
          ...this.manageClassFilter(actor),
          status: { not: TrainingClassStatus.CANCELLED },
        },
        select: { id: true },
      });
      if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp được phân công');

      const students = await this.prisma.enrollment.findMany({
        where: { trainingClassId: classId, status: activeEnrollmentStatuses },
        select: { studentId: true },
      });
      const material = await this.prisma.learningMaterial.create({
        data: {
          trainingClassId: classId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          ...file,
          createdById: actor.userId,
        },
        select: materialSummarySelect,
      });
      for (const { studentId } of students) {
        await this.notifications.notifyStudentAndParents(studentId, {
          type: NotificationType.LEARNING_MATERIAL_PUBLISHED,
          sourceType: NotificationSource.LEARNING_CONTENT,
          sourceId: material.id,
          dedupeKey: `learning-material:${material.id}`,
          title: 'Tài liệu học tập mới',
          message: `Giáo viên đã đăng tài liệu “${material.title}” cho lớp của bạn.`,
          hrefByRole: { [UserRole.STUDENT]: '#student-learning', [UserRole.PARENT]: '#parent-learning' },
        });
      }
      return material;
    } catch (error) {
      await this.files.remove(file.storageKey);
      throw error;
    }
  }

  async deleteMaterial(materialId: string, actor: LearningActor) {
    const material = await this.prisma.learningMaterial.findFirst({
      where: {
        id: materialId,
        trainingClass: this.manageClassFilter(actor),
      },
      select: { id: true, storageKey: true },
    });
    if (!material) throw new NotFoundException('Không tìm thấy tài liệu học tập trong phạm vi quản lý');
    await this.prisma.learningMaterial.delete({ where: { id: material.id } });
    if (material.storageKey) {
      await this.files.remove(material.storageKey).catch(() => undefined);
    }
    return { id: material.id, deleted: true };
  }

  async deleteAssignment(assignmentId: string, actor: LearningActor) {
    const assignment = await this.prisma.learningAssignment.findFirst({
      where: {
        id: assignmentId,
        trainingClass: this.manageClassFilter(actor),
      },
      select: {
        id: true,
        assessmentId: true,
        _count: { select: { submissions: true } },
      },
    });
    if (!assignment) throw new NotFoundException('Không tìm thấy bài tập trong phạm vi quản lý');
    if (assignment._count.submissions > 0) {
      throw new ConflictException('Không thể xóa bài tập đã có học viên nộp bài để bảo toàn dữ liệu học tập.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.learningAssignment.delete({ where: { id: assignment.id } });
      if (assignment.assessmentId) {
        const resultCount = await tx.assessmentResult.count({ where: { assessmentId: assignment.assessmentId } });
        if (resultCount === 0) {
          await tx.classAssessment.delete({ where: { id: assignment.assessmentId } }).catch(() => undefined);
        }
      }
    });
    return { id: assignment.id, deleted: true };
  }

  async createAssignment(classId: string, actor: LearningActor, dto: CreateLearningAssignmentDto) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Tên bài tập không được để trống');
    const isPublished = dto.isPublished ?? false;
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;

    const assignment = await this.withSerializableRetry(async (transaction) => {
      const trainingClass = await transaction.trainingClass.findFirst({
        where: {
          id: classId,
          ...this.manageClassFilter(actor),
          status: { notIn: [TrainingClassStatus.CANCELLED, TrainingClassStatus.COMPLETED] },
        },
        select: { id: true },
      });
      if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp đang được phân công');

      const assessment = await transaction.classAssessment.create({
        data: {
          trainingClassId: classId,
          title,
          description: dto.description?.trim() || null,
          maxScore: dto.maxScore ?? 10,
          weight: dto.weight ?? 1,
          resultsPublished: false,
          createdById: actor.userId,
        },
        select: { id: true, maxScore: true, weight: true, resultsPublished: true },
      });
      return transaction.learningAssignment.create({
        data: {
          trainingClassId: classId,
          assessmentId: assessment.id,
          title,
          description: dto.description?.trim() || null,
          dueAt,
          isPublished,
          publishedAt: isPublished ? new Date() : null,
          createdById: actor.userId,
        },
        select: {
          id: true,
          trainingClassId: true,
          assessmentId: true,
          title: true,
          description: true,
          dueAt: true,
          isPublished: true,
          publishedAt: true,
          createdAt: true,
          assessment: { select: { maxScore: true, weight: true, resultsPublished: true } },
        },
      });
    });

    if (assignment.isPublished) await this.notifyClass(assignment.trainingClassId, assignment.id, assignment.title);
    return assignment;
  }

  async publishAssignment(assignmentId: string, actor: LearningActor) {
    const assignment = await this.prisma.learningAssignment.findFirst({
      where: {
        id: assignmentId,
        trainingClass: this.manageClassFilter(actor),
      },
      select: { id: true, trainingClassId: true, title: true, isPublished: true },
    });
    if (!assignment) throw new NotFoundException('Không tìm thấy bài tập thuộc lớp được quản lý');
    if (assignment.isPublished) return assignment;

    const published = await this.prisma.learningAssignment.update({
      where: { id: assignmentId },
      data: { isPublished: true, publishedAt: new Date() },
      select: { id: true, trainingClassId: true, title: true, isPublished: true },
    });
    await this.notifyClass(published.trainingClassId, published.id, published.title);
    return published;
  }

  async publishAssignmentResults(assignmentId: string, actor: LearningActor) {
    const assignment = await this.prisma.learningAssignment.findFirst({
      where: { id: assignmentId, trainingClass: this.manageClassFilter(actor) },
      select: {
        id: true,
        trainingClassId: true,
        title: true,
        assessmentId: true,
        assessment: { select: { resultsPublished: true } },
      },
    });
    if (!assignment) throw new NotFoundException('Không tìm thấy bài tập thuộc lớp được quản lý');
    if (assignment.assessment.resultsPublished) return { id: assignment.id, resultsPublished: true };

    const resultCount = await this.prisma.assessmentResult.count({
      where: { assessmentId: assignment.assessmentId },
    });
    if (resultCount === 0) throw new BadRequestException('Chưa có điểm để công bố');

    await this.prisma.classAssessment.update({
      where: { id: assignment.assessmentId },
      data: { resultsPublished: true },
    });

    const enrollments = await this.prisma.enrollment.findMany({
      where: { trainingClassId: assignment.trainingClassId, status: activeEnrollmentStatuses },
      select: { studentId: true },
    });
    for (const { studentId } of enrollments) {
      await this.notifications.notifyStudentAndParents(studentId, {
        type: NotificationType.GRADE_UPDATED,
        sourceType: NotificationSource.GRADE,
        sourceId: assignment.assessmentId,
        dedupeKey: `assignment-grade-published:${assignment.id}`,
        title: 'Điểm bài tập đã được công bố',
        message: `Giáo viên đã công bố điểm cho bài “${assignment.title}”.`,
        hrefByRole: { [UserRole.STUDENT]: '#student-grades', [UserRole.PARENT]: '#parent-grades' },
      });
    }
    return { id: assignment.id, resultsPublished: true };
  }

  async submitAssignment(
    assignmentId: string,
    studentId: string,
    dto: SubmitAssignmentDto,
    file?: StoredLearningFile,
  ) {
    const content = dto.content?.trim() || null;
    if (!content && !file) throw new BadRequestException('Nhập nội dung hoặc đính kèm tệp trước khi nộp');

    try {
      const submission = await this.withSerializableRetry(async (transaction) => {
        const assignment = await transaction.learningAssignment.findFirst({
          where: { id: assignmentId, isPublished: true },
          select: { id: true, trainingClassId: true, assessmentId: true, dueAt: true },
        });
        if (!assignment) throw new NotFoundException('Không tìm thấy bài tập đang được giao');

        const enrollment = await transaction.enrollment.findFirst({
          where: {
            studentId,
            trainingClassId: assignment.trainingClassId,
            status: activeEnrollmentStatuses,
          },
          select: { id: true },
        });
        if (!enrollment) throw new NotFoundException('Bạn không có ghi danh đang học trong lớp này');

        const grade = await transaction.assessmentResult.findUnique({
          where: { assessmentId_enrollmentId: { assessmentId: assignment.assessmentId, enrollmentId: enrollment.id } },
          select: { id: true },
        });
        if (grade) throw new ConflictException('Bài đã được chấm và không thể nộp lại');

        const previous = await transaction.assignmentSubmission.findFirst({
          where: { assignmentId, enrollmentId: enrollment.id },
          orderBy: { attemptNumber: 'desc' },
          select: { attemptNumber: true },
        });
        return transaction.assignmentSubmission.create({
          data: {
            assignmentId,
            enrollmentId: enrollment.id,
            attemptNumber: (previous?.attemptNumber ?? 0) + 1,
            content,
            ...(file ?? {}),
          },
          select: {
            ...submissionSummarySelect,
            assignment: { select: { title: true, dueAt: true, trainingClass: { select: { teacherId: true } } } },
          },
        });
      });

      if (submission.assignment.trainingClass.teacherId) {
        await this.notifications.notifyUsers([submission.assignment.trainingClass.teacherId], {
          type: NotificationType.ASSIGNMENT_SUBMITTED,
          sourceType: NotificationSource.LEARNING_CONTENT,
          sourceId: submission.id,
          dedupeKey: `assignment-submission:${submission.id}`,
          title: 'Học viên đã nộp bài tập',
          message: `Có bài nộp mới cho bài “${submission.assignment.title}”.`,
          hrefByRole: { [UserRole.TEACHER]: '#teacher-learning' },
        });
      }
      return { ...submission, late: Boolean(submission.assignment.dueAt && submission.submittedAt > submission.assignment.dueAt) };
    } catch (error) {
      if (file) await this.files.remove(file.storageKey);
      throw error;
    }
  }

  async getMaterialFile(materialId: string, actor: LearningActor) {
    const material = await this.prisma.learningMaterial.findUnique({
      where: { id: materialId },
      select: {
        isPublished: true,
        storageKey: true,
        originalFilename: true,
        mimeType: true,
        fileSize: true,
        trainingClass: { select: { id: true, teacherId: true } },
      },
    });
    const isLearnerOrParent =
      actor.role === UserRole.STUDENT || actor.role === UserRole.PARENT;
    if (
      !material ||
      (isLearnerOrParent && !material.isPublished) ||
      !(await this.canAccessClass(material.trainingClass.id, material.trainingClass.teacherId, actor))
    ) {
      throw new NotFoundException('Không tìm thấy tài liệu');
    }
    return {
      buffer: await this.files.read(material.storageKey),
      filename: material.originalFilename,
      mimeType: material.mimeType,
      fileSize: material.fileSize,
    };
  }

  async getSubmissionFile(submissionId: string, actor: LearningActor) {
    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      select: {
        storageKey: true,
        originalFilename: true,
        mimeType: true,
        fileSize: true,
        assignment: { select: { trainingClassId: true, trainingClass: { select: { teacherId: true } } } },
        enrollment: {
          select: {
            trainingClassId: true,
            studentId: true,
            student: { select: { studentParentLinks: { select: { parentId: true } } } },
          },
        },
      },
    });
    if (!submission?.storageKey || !submission.originalFilename || !submission.mimeType || submission.fileSize === null) {
      throw new NotFoundException('Không tìm thấy tệp bài nộp');
    }
    const classId = submission.assignment.trainingClassId;
    const canAccessClass = await this.canAccessClass(classId, submission.assignment.trainingClass.teacherId, actor);
    const ownsSubmission = actor.role === UserRole.STUDENT && submission.enrollment.studentId === actor.userId;
    const parentOwnsSubmission = actor.role === UserRole.PARENT && submission.enrollment.student.studentParentLinks.some(
      ({ parentId }) => parentId === actor.userId,
    );
    if (
      !canAccessClass ||
      submission.enrollment.trainingClassId !== classId ||
      !(ownsSubmission || parentOwnsSubmission || actor.role === UserRole.TEACHER || actor.role === UserRole.ADMIN || actor.role === UserRole.TRAINING_STAFF)
    ) {
      throw new NotFoundException('Không tìm thấy tệp bài nộp');
    }
    return {
      buffer: await this.files.read(submission.storageKey),
      filename: submission.originalFilename,
      mimeType: submission.mimeType,
      fileSize: submission.fileSize,
    };
  }

  private async listLearnerLearning(studentIds: string[], includeSubmissionContent: boolean) {
    if (studentIds.length === 0) return [];
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId: { in: studentIds }, status: learnerContentStatuses },
      orderBy: [{ enrolledAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        studentId: true,
        status: true,
        certificate: { select: { id: true, verificationCode: true, issuedAt: true } },
        trainingClass: {
          select: {
            id: true,
            code: true,
            name: true,
            course: {
              select: {
                code: true,
                name: true,
                program: { select: { id: true, code: true, name: true } },
              },
            },
            learningMaterials: {
              where: { isPublished: true },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              select: materialSummarySelect,
            },
            learningAssignments: {
              where: { isPublished: true },
              orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
              select: {
                id: true,
                trainingClassId: true,
                assessmentId: true,
                title: true,
                description: true,
                dueAt: true,
                publishedAt: true,
                assessment: { select: { maxScore: true, weight: true } },
              },
            },
            learningQuizzes: {
              where: { isPublished: true },
              orderBy: [{ opensAt: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
              select: {
                id: true,
                assessmentId: true,
                title: true,
                description: true,
                opensAt: true,
                dueAt: true,
                durationMinutes: true,
                attemptLimit: true,
                publishedAt: true,
                assessment: { select: { maxScore: true, weight: true, resultsPublished: true } },
              },
            },
          },
        },
      },
    });
    const enrollmentIds = enrollments.map(({ id }) => id);
    const assignments = enrollments.flatMap(({ trainingClass }) => trainingClass.learningAssignments);
    const assignmentIds = [...new Set(assignments.map(({ id }) => id))];
    const quizzes = enrollments.flatMap(({ trainingClass }) => trainingClass.learningQuizzes);
    const quizIds = [...new Set(quizzes.map(({ id }) => id))];
    const assessmentIds = [...new Set([
      ...assignments.map(({ assessmentId }) => assessmentId),
      ...quizzes.map(({ assessmentId }) => assessmentId),
    ])];
    const [submissions, results] = await Promise.all([
          assignmentIds.length > 0 ? this.prisma.assignmentSubmission.findMany({
            where: { assignmentId: { in: assignmentIds }, enrollmentId: { in: enrollmentIds } },
            orderBy: [{ attemptNumber: 'desc' }, { submittedAt: 'desc' }],
            select: {
              ...submissionSummarySelect,
              ...(includeSubmissionContent ? {} : { content: false }),
            },
          }) : Promise.resolve([]),
          assessmentIds.length > 0 ? this.prisma.assessmentResult.findMany({
            where: {
              assessmentId: { in: assessmentIds },
              enrollmentId: { in: enrollmentIds },
              assessment: { is: { resultsPublished: true } },
            },
            select: { id: true, assessmentId: true, enrollmentId: true, score: true, feedback: true, updatedAt: true },
          }) : Promise.resolve([]),
        ]);

    const attendanceRecords = enrollmentIds.length > 0
      ? await this.prisma.attendanceRecord.findMany({
          where: {
            enrollmentId: { in: enrollmentIds },
            status: { not: null },
            session: {
              is: {
                sessionDate: { lte: new Date() },
                sessionType: ClassSessionType.REGULAR,
                status: {
                  notIn: [ClassSessionStatus.CANCELLED, ClassSessionStatus.POSTPONED],
                },
              },
            },
          },
          select: { enrollmentId: true, status: true },
        })
      : [];

    const quizAttempts = quizIds.length === 0
      ? []
      : await this.prisma.learningQuizAttempt.findMany({
          where: { quizId: { in: quizIds }, enrollmentId: { in: enrollmentIds } },
          orderBy: [{ attemptNumber: 'desc' }, { startedAt: 'desc' }],
          select: {
            id: true,
            quizId: true,
            enrollmentId: true,
            attemptNumber: true,
            status: true,
            startedAt: true,
            expiresAt: true,
            submittedAt: true,
            score: true,
          },
        });

    const assignmentClass = new Map(assignments.map((assignment) => [assignment.id, assignment.trainingClassId]));
    const submissionsByKey = new Map<string, typeof submissions>();
    for (const submission of submissions) {
      const key = `${submission.assignmentId}:${submission.enrollmentId}`;
      const current = submissionsByKey.get(key) ?? [];
      current.push(submission);
      submissionsByKey.set(key, current);
    }
    const resultByKey = new Map(results.map((result) => [`${result.assessmentId}:${result.enrollmentId}`, result]));
    const quizAttemptsByKey = new Map<string, typeof quizAttempts>();
    for (const attempt of quizAttempts) {
      const key = `${attempt.quizId}:${attempt.enrollmentId}`;
      const current = quizAttemptsByKey.get(key) ?? [];
      current.push(attempt);
      quizAttemptsByKey.set(key, current);
    }
    const attendanceByEnrollment = new Map<string, typeof attendanceRecords>();
    for (const record of attendanceRecords) {
      const current = attendanceByEnrollment.get(record.enrollmentId) ?? [];
      current.push(record);
      attendanceByEnrollment.set(record.enrollmentId, current);
    }
    const studentById = new Map<string, typeof enrollments>();
    for (const enrollment of enrollments) {
      const own = studentById.get(enrollment.studentId) ?? [];
      own.push(enrollment);
      studentById.set(enrollment.studentId, own);
    }

    return studentIds.map((studentId) => ({
      studentId,
      classes: (studentById.get(studentId) ?? []).map((enrollment) => {
        const assignmentsForClass = enrollment.trainingClass.learningAssignments
          .filter((assignment) => assignmentClass.get(assignment.id) === enrollment.trainingClass.id)
          .map((assignment) => {
            const ownSubmissions = submissionsByKey.get(`${assignment.id}:${enrollment.id}`) ?? [];
            const latest = ownSubmissions[0] ?? null;
            return {
              id: assignment.id,
              assessmentId: assignment.assessmentId,
              title: assignment.title,
              description: assignment.description,
              dueAt: assignment.dueAt,
              publishedAt: assignment.publishedAt,
              maxScore: assignment.assessment.maxScore,
              submissions: ownSubmissions.map((submission) => ({
                ...submission,
                late: Boolean(assignment.dueAt && submission.submittedAt > assignment.dueAt),
              })),
              latestSubmission: latest,
              submissionCount: ownSubmissions.length,
              grade: latest ? resultByKey.get(`${assignment.assessmentId}:${enrollment.id}`) ?? null : null,
            };
          });
        const quizzesForClass = enrollment.trainingClass.learningQuizzes.map((quiz) => {
          const ownAttempts = quizAttemptsByKey.get(`${quiz.id}:${enrollment.id}`) ?? [];
          const latest = ownAttempts[0] ?? null;
          return {
            id: quiz.id,
            assessmentId: quiz.assessmentId,
            title: quiz.title,
            description: quiz.description,
            opensAt: quiz.opensAt,
            dueAt: quiz.dueAt,
            durationMinutes: quiz.durationMinutes,
            attemptLimit: quiz.attemptLimit,
            publishedAt: quiz.publishedAt,
            maxScore: quiz.assessment.maxScore,
            resultsPublished: quiz.assessment.resultsPublished,
            attemptCount: ownAttempts.length,
            latestAttempt: latest ? {
              id: latest.id,
              attemptNumber: latest.attemptNumber,
              status: latest.status,
              startedAt: latest.startedAt,
              expiresAt: latest.expiresAt,
              submittedAt: latest.submittedAt,
              score: quiz.assessment.resultsPublished ? latest.score : null,
            } : null,
          };
        });
        const attendance = attendanceByEnrollment.get(enrollment.id) ?? [];
        const markedSessions = attendance.filter(({ status }) => status !== null);
        const attendedSessions = markedSessions.filter(({ status }) =>
          status === AttendanceStatus.PRESENT || status === AttendanceStatus.LATE,
        ).length;
        return {
          enrollmentId: enrollment.id,
          status: enrollment.status,
          certificate: enrollment.certificate ?? null,
          trainingClass: {
            id: enrollment.trainingClass.id,
            code: enrollment.trainingClass.code,
            name: enrollment.trainingClass.name,
            course: enrollment.trainingClass.course,
          },
          materials: enrollment.trainingClass.learningMaterials,
          assignments: assignmentsForClass,
          quizzes: quizzesForClass,
          progress: {
            attendance: {
              markedSessions: markedSessions.length,
              attendedSessions,
              lateSessions: markedSessions.filter(({ status }) => status === AttendanceStatus.LATE).length,
              absentSessions: markedSessions.filter(({ status }) => status === AttendanceStatus.ABSENT).length,
              excusedSessions: markedSessions.filter(({ status }) => status === AttendanceStatus.EXCUSED).length,
              attendanceRatePercent: markedSessions.length > 0
                ? Math.round((attendedSessions / markedSessions.length) * 100)
                : null,
            },
            assignments: {
              publishedCount: assignmentsForClass.length,
              submittedCount: assignmentsForClass.filter(({ submissionCount }) => submissionCount > 0).length,
            },
            quizzes: {
              publishedCount: quizzesForClass.length,
              submittedCount: quizzesForClass.filter(({ latestAttempt }) => latestAttempt?.status === QuizAttemptStatus.SUBMITTED).length,
            },
            publishedGradeCount: assignmentsForClass.filter(({ grade }) => grade !== null).length
              + quizzesForClass.filter(({ latestAttempt }) => latestAttempt?.score !== null && latestAttempt?.score !== undefined).length,
          },
        };
      }),
    }));
  }

  private async canAccessClass(classId: string, teacherId: string | null, actor: LearningActor) {
    if (actor.role === UserRole.ADMIN || actor.role === UserRole.TRAINING_STAFF) return true;
    if (actor.role === UserRole.TEACHER) return teacherId === actor.userId;
    const enrollmentWhere: Prisma.EnrollmentWhereInput = {
      trainingClassId: classId,
      status: learnerContentStatuses,
      ...(actor.role === UserRole.STUDENT
        ? { studentId: actor.userId }
        : actor.role === UserRole.PARENT
          ? { student: { studentParentLinks: { some: { parentId: actor.userId } } } }
          : { id: '__no_access__' }),
    };
    return (await this.prisma.enrollment.count({ where: enrollmentWhere })) > 0;
  }

  private manageClassFilter(actor: LearningActor): Prisma.TrainingClassWhereInput {
    return actor.role === UserRole.TEACHER ? { teacherId: actor.userId } : {};
  }

  private async notifyClass(classId: string, assignmentId: string, title: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { trainingClassId: classId, status: activeEnrollmentStatuses },
      select: { studentId: true },
    });
    for (const { studentId } of enrollments) {
      await this.notifications.notifyStudentAndParents(studentId, {
        type: NotificationType.ASSIGNMENT_PUBLISHED,
        sourceType: NotificationSource.LEARNING_CONTENT,
        sourceId: assignmentId,
        dedupeKey: `assignment-published:${assignmentId}`,
        title: 'Bài tập mới được giao',
        message: `Giáo viên đã giao bài “${title}” cho lớp của bạn.`,
        hrefByRole: { [UserRole.STUDENT]: '#student-learning', [UserRole.PARENT]: '#parent-learning' },
      });
    }
  }

  private async notifyQuizClass(classId: string, quizId: string, title: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { trainingClassId: classId, status: activeEnrollmentStatuses },
      select: { studentId: true },
    });
    for (const { studentId } of enrollments) {
      await this.notifications.notifyStudentAndParents(studentId, {
        type: NotificationType.QUIZ_PUBLISHED,
        sourceType: NotificationSource.LEARNING_CONTENT,
        sourceId: quizId,
        dedupeKey: `quiz-published:${quizId}`,
        title: 'Bài kiểm tra mới đã được giao',
        message: `Giáo viên đã công bố bài “${title}” cho lớp của bạn.`,
        hrefByRole: { [UserRole.STUDENT]: '#student-learning', [UserRole.PARENT]: '#parent-learning' },
      });
    }
  }

  private async withSerializableRetry<T>(
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) throw error;
        if (attempt === 3) throw new ConflictException('Dữ liệu bài tập vừa thay đổi đồng thời. Vui lòng thử lại.');
      }
    }
    throw new ConflictException('Không thể lưu bài nộp. Vui lòng thử lại.');
  }

  private hasPrismaCode(error: unknown, code: string) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }
}
