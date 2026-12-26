import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  EnrollmentStatus,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { GlobalSearchQueryDto } from './dto/global-search-query.dto';

export type SearchActor = { userId: string; role: UserRole };
export type SearchResultType = 'class' | 'course' | 'student' | 'teacher' | 'parent';
export type GlobalSearchItem = {
  type: SearchResultType;
  id: string;
  title: string;
  subtitle: string;
};

const activeEnrollments: Prisma.EnrollmentWhereInput = {
  status: { in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED] },
};

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(actor: SearchActor, query: GlobalSearchQueryDto) {
    const term = query.q.trim();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 8;
    const contains = { contains: term, mode: 'insensitive' as const };
    const classMatch: Prisma.TrainingClassWhereInput = {
      OR: [
        { code: contains },
        { name: contains },
        { course: { code: contains } },
        { course: { name: contains } },
      ],
    };
    const classScope = this.classScope(actor);
    const classWhere: Prisma.TrainingClassWhereInput = {
      AND: [classMatch, classScope],
    };
    const courseMatch: Prisma.CourseWhereInput = {
      OR: [{ code: contains }, { name: contains }],
    };
    const courseWhere: Prisma.CourseWhereInput = actor.role === UserRole.ADMIN ||
      actor.role === UserRole.TRAINING_STAFF
      ? courseMatch
      : { AND: [courseMatch, { isActive: true }, { classes: { some: classScope } }] };
    const peopleWhere = this.peopleScope(actor, contains);

    const [classCount, courseCount, peopleCount] = await Promise.all([
      this.prisma.trainingClass.count({ where: classWhere }),
      this.prisma.course.count({ where: courseWhere }),
      peopleWhere ? this.prisma.user.count({ where: peopleWhere }) : Promise.resolve(0),
    ]);

    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const classWindow = this.windowForGroup(0, classCount, start, end);
    const courseWindow = this.windowForGroup(classCount, courseCount, start, end);
    const peopleWindow = this.windowForGroup(
      classCount + courseCount,
      peopleCount,
      start,
      end,
    );

    const [classes, courses, people] = await Promise.all([
      classWindow
        ? this.prisma.trainingClass.findMany({
            where: classWhere,
            orderBy: [{ code: 'asc' }, { name: 'asc' }, { id: 'asc' }],
            skip: classWindow.skip,
            take: classWindow.take,
            select: {
              id: true,
              code: true,
              name: true,
              status: true,
              course: { select: { code: true, name: true } },
            },
          })
        : Promise.resolve([]),
      courseWindow
        ? this.prisma.course.findMany({
            where: courseWhere,
            orderBy: [{ code: 'asc' }, { name: 'asc' }, { id: 'asc' }],
            skip: courseWindow.skip,
            take: courseWindow.take,
            select: { id: true, code: true, name: true, level: true },
          })
        : Promise.resolve([]),
      peopleWindow && peopleWhere
        ? this.prisma.user.findMany({
            where: peopleWhere,
            orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
            skip: peopleWindow.skip,
            take: peopleWindow.take,
            select: { id: true, fullName: true, role: true },
          })
        : Promise.resolve([]),
    ]);

    const items: GlobalSearchItem[] = [
      ...classes.map((trainingClass) => ({
        type: 'class' as const,
        id: trainingClass.id,
        title: `${trainingClass.code} · ${trainingClass.name}`,
        subtitle: `${trainingClass.course.code} · ${trainingClass.course.name} · ${trainingClass.status}`,
      })),
      ...courses.map((course) => ({
        type: 'course' as const,
        id: course.id,
        title: `${course.code} · ${course.name}`,
        subtitle: `Khóa học${course.level ? ` · ${course.level}` : ''}`,
      })),
      ...people.map((person) => ({
        type: this.personType(person.role),
        id: person.id,
        title: person.fullName,
        subtitle: this.roleLabel(person.role),
      })),
    ];
    const total = classCount + courseCount + peopleCount;

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private classScope(actor: SearchActor): Prisma.TrainingClassWhereInput {
    switch (actor.role) {
      case UserRole.ADMIN:
      case UserRole.TRAINING_STAFF:
        return {};
      case UserRole.TEACHER:
        return { teacherId: actor.userId };
      case UserRole.STUDENT:
        return {
          OR: [
            { status: TrainingClassStatus.OPEN },
            { enrollments: { some: { studentId: actor.userId, ...activeEnrollments } } },
          ],
        };
      case UserRole.PARENT:
        return {
          enrollments: {
            some: {
              ...activeEnrollments,
              student: { studentParentLinks: { some: { parentId: actor.userId } } },
            },
          },
        };
      default:
        return { id: '__no_search_access__' };
    }
  }

  private peopleScope(
    actor: SearchActor,
    contains: { contains: string; mode: 'insensitive' },
  ): Prisma.UserWhereInput | null {
    const nameMatch: Prisma.UserWhereInput = {
      OR: [{ fullName: contains }, { email: contains }],
    };

    switch (actor.role) {
      case UserRole.ADMIN:
      case UserRole.TRAINING_STAFF:
        return {
          AND: [
            nameMatch,
            {
              isActive: true,
              role: { in: [UserRole.STUDENT, UserRole.TEACHER, UserRole.PARENT] },
            },
          ],
        };
      case UserRole.TEACHER:
        return {
          AND: [
            nameMatch,
            {
              role: UserRole.STUDENT,
              isActive: true,
              enrollments: {
                some: {
                  ...activeEnrollments,
                  trainingClass: { teacherId: actor.userId },
                },
              },
            },
          ],
        };
      case UserRole.PARENT:
        return {
          AND: [
            nameMatch,
            {
              role: UserRole.STUDENT,
              isActive: true,
              studentParentLinks: { some: { parentId: actor.userId } },
            },
          ],
        };
      case UserRole.STUDENT:
      default:
        return null;
    }
  }

  private windowForGroup(
    groupStart: number,
    groupCount: number,
    pageStart: number,
    pageEnd: number,
  ) {
    const overlapStart = Math.max(groupStart, pageStart);
    const overlapEnd = Math.min(groupStart + groupCount, pageEnd);
    if (overlapStart >= overlapEnd) return null;
    return { skip: overlapStart - groupStart, take: overlapEnd - overlapStart };
  }

  private personType(role: UserRole): SearchResultType {
    if (role === UserRole.TEACHER) return 'teacher';
    if (role === UserRole.PARENT) return 'parent';
    return 'student';
  }

  private roleLabel(role: UserRole) {
    const labels: Record<UserRole, string> = {
      [UserRole.ADMIN]: 'Quản trị viên',
      [UserRole.TRAINING_STAFF]: 'Nhân viên đào tạo',
      [UserRole.TEACHER]: 'Giáo viên',
      [UserRole.STUDENT]: 'Học viên',
      [UserRole.PARENT]: 'Phụ huynh',
    };
    return labels[role];
  }
}
