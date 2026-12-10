import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums';
import { Observable, from, map, mergeMap } from 'rxjs';
import { AuditLogsService } from './audit-logs.service';

interface RequestWithActor {
  method?: string;
  baseUrl?: string;
  route?: { path?: unknown };
  user?: { userId?: unknown; role?: unknown };
}

interface HttpResponse {
  statusCode?: number;
}

@Injectable()
export class AuditLogsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogsInterceptor.name);

  constructor(private readonly auditLogs: AuditLogsService) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithActor>();
    const response = http.getResponse<HttpResponse>();
    const method = request.method?.toUpperCase();
    const actorId = request.user?.userId;
    const actorRole = request.user?.role;
    const routePath = request.route?.path;

    if (
      !method ||
      !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ||
      typeof actorId !== 'string' ||
      typeof actorRole !== 'string' ||
      !Object.values(UserRole).includes(actorRole as UserRole) ||
      typeof routePath !== 'string'
    ) {
      return next.handle();
    }

    const safeRoute = `${request.baseUrl ?? ''}${routePath}`.slice(0, 200);

    return next.handle().pipe(
      mergeMap((result) =>
        from(
          this.recordSuccessfulMutation({
            actorId,
            actorRole: actorRole as UserRole,
            httpMethod: method,
            route: safeRoute,
            statusCode: response.statusCode ?? 200,
          }),
        ).pipe(map(() => result)),
      ),
    );
  }

  private async recordSuccessfulMutation(
    event: Parameters<AuditLogsService['record']>[0],
  ): Promise<void> {
    if (event.statusCode < 200 || event.statusCode >= 300) return;

    try {
      await this.auditLogs.record(event);
    } catch {
      // Do not turn a completed business operation into a failed HTTP response.
      this.logger.error('Could not persist an audit event for a completed mutation');
    }
  }
}
