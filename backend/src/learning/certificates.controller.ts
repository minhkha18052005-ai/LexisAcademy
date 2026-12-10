import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { LearningService } from './learning.service';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatViDate(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return escapeHtml(value);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function wantsHtml(req?: Request): boolean {
  const accept = String(req?.headers?.accept ?? '').toLowerCase();
  return accept.includes('text/html') && !accept.includes('application/json');
}

function renderValidCertificateHtml(payload: {
  certificate?: {
    verificationCode?: string;
    issuedAt?: Date | string;
    enrollment?: {
      student?: { fullName?: string };
      trainingClass?: {
        code?: string;
        name?: string;
        course?: { code?: string; name?: string };
      };
    };
  };
}): string {
  const cert = payload.certificate ?? {};
  const studentName = escapeHtml(cert.enrollment?.student?.fullName ?? 'Học viên');
  const courseName = escapeHtml(cert.enrollment?.trainingClass?.course?.name ?? '—');
  const courseCode = escapeHtml(cert.enrollment?.trainingClass?.course?.code ?? '');
  const className = escapeHtml(cert.enrollment?.trainingClass?.name ?? '—');
  const classCode = escapeHtml(cert.enrollment?.trainingClass?.code ?? '');
  const verificationCode = escapeHtml(cert.verificationCode ?? '');
  const issuedDate = escapeHtml(formatViDate(cert.issuedAt));

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Xác minh chứng nhận | Lexis Academy</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px 16px;
      background: #f8fafc;
      color: #0f172a;
      font-family: "Be Vietnam Pro", "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .sheet {
      width: min(100%, 680px);
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
      overflow: hidden;
    }
    .banner {
      padding: 24px 28px;
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #2563eb 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .mark {
      width: 40px; height: 40px; border-radius: 10px;
      background: rgba(255,255,255,0.16);
      border: 1px solid rgba(255,255,255,0.28);
      display: grid; place-items: center;
      font-weight: 800; font-size: 18px;
    }
    .brand strong { display: block; font-size: 16px; letter-spacing: 0.04em; }
    .brand small { display: block; font-size: 12px; opacity: 0.85; }
    .badge {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 12px; border-radius: 999px;
      background: #ecfdf5; color: #047857;
      font-size: 12.5px; font-weight: 700;
    }
    .content { padding: 28px; }
    .eyebrow {
      margin: 0; font-size: 11.5px; font-weight: 700;
      letter-spacing: 0.08em; text-transform: uppercase; color: #2563eb;
    }
    h1 { margin: 6px 0 4px; font-size: 24px; line-height: 1.25; }
    .subtitle { margin: 0 0 22px; font-size: 14px; color: #475569; }
    .recipient {
      padding: 18px 20px; border-radius: 12px;
      background: #f8fafc; border: 1px solid #e2e8f0;
      margin-bottom: 18px;
    }
    .recipient span { display: block; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600; letter-spacing: 0.04em; }
    .recipient strong { display: block; margin-top: 4px; font-size: 22px; color: #0f172a; }
    .grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
    }
    .field {
      padding: 12px 14px; border-radius: 10px;
      border: 1px solid #e2e8f0; background: #ffffff;
    }
    .field.full { grid-column: 1 / -1; }
    .field span { display: block; font-size: 11.5px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
    .field strong { display: block; margin-top: 4px; font-size: 14.5px; color: #0f172a; word-break: break-word; }
    .field code {
      display: inline-block; margin-top: 6px; padding: 5px 10px;
      border-radius: 6px; background: #eff6ff; color: #1d4ed8;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13px; word-break: break-all;
    }
    .actions {
      margin-top: 22px; display: flex; flex-wrap: wrap; gap: 10px;
      justify-content: space-between; align-items: center;
      padding-top: 16px; border-top: 1px solid #e2e8f0;
    }
    .actions small { color: #64748b; font-size: 12.5px; }
    .btn {
      padding: 9px 16px; border-radius: 8px; border: 1px solid #cbd5e1;
      background: #2563eb; color: #ffffff; border-color: #2563eb;
      font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .btn:hover { background: #1d4ed8; }
    @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } .content { padding: 20px; } }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { box-shadow: none; border-color: #cbd5e1; }
      .actions button { display: none; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <header class="banner">
      <div class="brand">
        <div class="mark">L</div>
        <div>
          <strong>LEXIS ACADEMY</strong>
          <small>Hệ thống Quản lý Đào tạo Ngoại ngữ</small>
        </div>
      </div>
      <span class="badge">✓ Chứng nhận hợp lệ</span>
    </header>
    <section class="content">
      <p class="eyebrow">XÁC MINH CHỨNG NHẬN HOÀN THÀNH NỘI BỘ</p>
      <h1>Chứng nhận hoàn thành khóa học</h1>
      <p class="subtitle">Thông tin bên dưới được xác thực trực tiếp từ cơ sở dữ liệu đào tạo của Lexis Academy.</p>

      <div class="recipient">
        <span>Học viên được cấp</span>
        <strong>${studentName}</strong>
      </div>

      <div class="grid">
        <div class="field">
          <span>Khóa học</span>
          <strong>${courseName}${courseCode ? ` (${courseCode})` : ''}</strong>
        </div>
        <div class="field">
          <span>Lớp học</span>
          <strong>${className}${classCode ? ` (${classCode})` : ''}</strong>
        </div>
        <div class="field">
          <span>Ngày cấp chứng nhận</span>
          <strong>${issuedDate}</strong>
        </div>
        <div class="field">
          <span>Trạng thái xác thực</span>
          <strong style="color:#047857;">Hợp lệ (Đã xác minh)</strong>
        </div>
        <div class="field full">
          <span>Mã xác minh duy nhất</span>
          <code>${verificationCode}</code>
        </div>
      </div>

      <div class="actions">
        <small>Chứng nhận nội bộ cấp bởi Lexis Academy.</small>
        <button class="btn" type="button" onclick="window.print()">In chứng nhận</button>
      </div>
    </section>
  </main>
</body>
</html>`;
}

function renderNotFoundCertificateHtml(code: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Không tìm thấy chứng nhận | Lexis Academy</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      padding: 24px 16px; background: #f8fafc; color: #0f172a;
      font-family: "Be Vietnam Pro", "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .card {
      width: min(100%, 520px); padding: 28px; background: #ffffff;
      border: 1px solid #fecaca; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);
    }
    .badge {
      display: inline-block; padding: 5px 12px; border-radius: 999px;
      background: #fef2f2; color: #b91c1c; font-size: 12.5px; font-weight: 700;
    }
    h1 { margin: 12px 0 8px; font-size: 20px; }
    p { margin: 0; font-size: 14px; color: #475569; line-height: 1.55; }
    code {
      display: inline-block; margin-top: 12px; padding: 6px 10px;
      border-radius: 6px; background: #f1f5f9; color: #334155; word-break: break-all;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">Không hợp lệ</span>
    <h1>Không tìm thấy chứng nhận</h1>
    <p>Mã xác minh bên dưới không tồn tại trong hệ thống đào tạo Lexis Academy hoặc đã nhập sai ký tự.</p>
    <code>${escapeHtml(code)}</code>
  </main>
</body>
</html>`;
}

@ApiTags('Certificates')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly learningService: LearningService) {}

  @Get('verify/:verificationCode')
  @ApiOperation({ summary: 'Xác minh mã chứng nhận hoàn thành nội bộ' })
  async verify(
    @Param('verificationCode') verificationCode: string,
    @Req() req?: Request,
    @Res({ passthrough: true }) res?: Response,
  ) {
    if (!wantsHtml(req) || !res) {
      return this.learningService.verifyCertificate(verificationCode);
    }

    try {
      const result = await this.learningService.verifyCertificate(verificationCode);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return renderValidCertificateHtml(result);
    } catch (error) {
      if (error instanceof NotFoundException) {
        res.status(404);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return renderNotFoundCertificateHtml(verificationCode);
      }
      throw error;
    }
  }
}
