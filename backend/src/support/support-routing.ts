import { SupportTicketCategory, UserRole } from '../generated/prisma/enums';

export type SupportDepartment = 'ADMIN' | 'TRAINING_STAFF' | 'TRIAGE';

export type SupportRoutingDecision = {
  department: SupportDepartment;
  label: string;
  notifyRoles: UserRole[];
};

const TECHNICAL_KEYWORDS = [
  'lỗi website',
  'loi website',
  'lỗi web',
  'lỗi đăng nhập',
  'loi dang nhap',
  'lỗi giao diện',
  'loi giao dien',
  'lỗi hệ thống',
  'loi he thong',
  'lỗi tài khoản',
  'lỗi phân quyền',
  'lỗi bảo mật',
  'bảo mật',
  'lỗi kỹ thuật',
  'không tải được',
  'trắng trang',
  'mất kết nối',
  '500',
  '403',
  '401',
  'bug',
];

const TRAINING_KEYWORDS = [
  'khóa học',
  'chương trình',
  'ghi danh',
  'chuyển lớp',
  'lịch học',
  'học phí',
  'công nợ',
  'nghỉ học',
  'học bù',
  'điểm danh',
  'kết quả',
  'chứng nhận',
  'tư vấn',
];

/**
 * Deterministic rule-based ticket routing (zero AI / LLM dependencies).
 */
export function resolveSupportDepartment(
  category: SupportTicketCategory,
  subject = '',
  body = '',
): SupportRoutingDecision {
  const combined = `${subject} ${body}`.toLocaleLowerCase('vi');

  if (category === SupportTicketCategory.ACCOUNT) {
    return {
      department: 'ADMIN',
      label: 'Quản trị viên (Kỹ thuật & Tài khoản)',
      notifyRoles: [UserRole.ADMIN],
    };
  }

  if (
    category === SupportTicketCategory.TRAINING ||
    category === SupportTicketCategory.CLASS_SCHEDULE ||
    category === SupportTicketCategory.ATTENDANCE ||
    category === SupportTicketCategory.PAYMENT ||
    category === SupportTicketCategory.LEARNING
  ) {
    if (
      category === SupportTicketCategory.PAYMENT &&
      TECHNICAL_KEYWORDS.some((kw) => combined.includes(kw))
    ) {
      return {
        department: 'ADMIN',
        label: 'Quản trị viên (Kỹ thuật thanh toán)',
        notifyRoles: [UserRole.ADMIN],
      };
    }
    return {
      department: 'TRAINING_STAFF',
      label: 'Nhân viên đào tạo',
      notifyRoles: [UserRole.TRAINING_STAFF],
    };
  }

  // Category === OTHER: deterministic keyword rules, otherwise TRIAGE queue
  if (TECHNICAL_KEYWORDS.some((kw) => combined.includes(kw))) {
    return {
      department: 'ADMIN',
      label: 'Quản trị viên (Kỹ thuật)',
      notifyRoles: [UserRole.ADMIN],
    };
  }
  if (TRAINING_KEYWORDS.some((kw) => combined.includes(kw))) {
    return {
      department: 'TRAINING_STAFF',
      label: 'Nhân viên đào tạo',
      notifyRoles: [UserRole.TRAINING_STAFF],
    };
  }

  return {
    department: 'TRIAGE',
    label: 'Hàng chờ phân loại',
    notifyRoles: [UserRole.ADMIN, UserRole.TRAINING_STAFF],
  };
}
