import type { SupportTicketCategory } from './support'

export type SupportDepartment = 'ADMIN' | 'TRAINING_STAFF' | 'TRIAGE'

export type SupportFaqItem = {
  id: string
  topic: string
  category: SupportTicketCategory
  question: string
  answer: string
  keywords: string[]
}

const TECHNICAL_KEYWORDS = [
  'lỗi website',
  'lỗi web',
  'lỗi đăng nhập',
  'lỗi giao diện',
  'lỗi hệ thống',
  'lỗi tài khoản',
  'lỗi phân quyền',
  'bảo mật',
  'lỗi kỹ thuật',
  'không tải được',
  'trắng trang',
  '500',
  '403',
  '401',
  'bug',
]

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
]

/**
 * Deterministic rule-based routing helper matching backend (zero AI).
 */
export function resolveSupportDepartmentClient(
  category: SupportTicketCategory,
  subject = '',
  body = '',
): { department: SupportDepartment; label: string } {
  const combined = `${subject} ${body}`.toLocaleLowerCase('vi')

  if (category === 'ACCOUNT') {
    return { department: 'ADMIN', label: 'Quản trị viên (Kỹ thuật & Tài khoản)' }
  }
  if (
    category === 'TRAINING' ||
    category === 'CLASS_SCHEDULE' ||
    category === 'ATTENDANCE' ||
    category === 'PAYMENT' ||
    category === 'LEARNING'
  ) {
    if (category === 'PAYMENT' && TECHNICAL_KEYWORDS.some((kw) => combined.includes(kw))) {
      return { department: 'ADMIN', label: 'Quản trị viên (Kỹ thuật thanh toán)' }
    }
    return { department: 'TRAINING_STAFF', label: 'Nhân viên đào tạo' }
  }
  if (TECHNICAL_KEYWORDS.some((kw) => combined.includes(kw))) {
    return { department: 'ADMIN', label: 'Quản trị viên (Kỹ thuật)' }
  }
  if (TRAINING_KEYWORDS.some((kw) => combined.includes(kw))) {
    return { department: 'TRAINING_STAFF', label: 'Nhân viên đào tạo' }
  }
  return { department: 'TRIAGE', label: 'Hàng chờ phân loại' }
}

/**
 * Curated static FAQ knowledge base (no AI / LLM).
 */
export const CURATED_SUPPORT_FAQ: SupportFaqItem[] = [
  {
    id: 'faq-usage',
    topic: 'Cách sử dụng website',
    category: 'OTHER',
    question: 'Làm sao mở nhanh các chức năng và chuyển qua lại giữa nhiều màn hình?',
    answer: 'Dùng Menu hoặc thanh bên trái để mở chức năng. Các màn hình đang mở xuất hiện ở thanh Tab phía trên để chuyển nhanh mà không cần tải lại, hoặc nhấn Ctrl+K để tìm kiếm toàn cục.',
    keywords: ['menu', 'tab', 'sử dụng', 'tìm kiếm', 'ctrl+k'],
  },
  {
    id: 'faq-login',
    topic: 'Đăng nhập',
    category: 'ACCOUNT',
    question: 'Quên mật khẩu hoặc tài khoản bị tạm khóa thì xử lý như thế nào?',
    answer: 'Liên hệ Quản trị viên bằng yêu cầu thuộc nhóm Tài khoản & Bảo mật để được kiểm tra trạng thái kích hoạt. Tuyệt đối không chia sẻ mật khẩu qua tin nhắn.',
    keywords: ['đăng nhập', 'mật khẩu', 'tạm khóa', 'tài khoản'],
  },
  {
    id: 'faq-courses',
    topic: 'Khóa học',
    category: 'TRAINING',
    question: 'Chương trình đào tạo, khóa học và lớp học khác nhau như thế nào?',
    answer: 'Chương trình là lộ trình tổng thể (VD: IELTS, Cambridge, CEFR). Khóa học thuộc chương trình có cấp độ và học phí riêng. Lớp học là ca tổ chức thực tế có lịch học, phòng và giáo viên.',
    keywords: ['khóa học', 'chương trình', 'lớp học', 'ielts', 'cefr'],
  },
  {
    id: 'faq-enrollment',
    topic: 'Ghi danh',
    category: 'TRAINING',
    question: 'Vì sao ghi danh của tôi ở trạng thái Danh sách chờ (Waitlist)?',
    answer: 'Khi lớp đã đạt đủ sĩ số tối đa, hệ thống xếp yêu cầu vào hàng chờ theo thứ tự thời gian. Khi có chỗ trống, nhân viên đào tạo sẽ mời người đầu danh sách.',
    keywords: ['ghi danh', 'danh sách chờ', 'waitlist', 'hết chỗ'],
  },
  {
    id: 'faq-schedule',
    topic: 'Lịch học',
    category: 'CLASS_SCHEDULE',
    question: 'Xem lịch học theo tuần, tháng hoặc kiểm tra đổi phòng ở đâu?',
    answer: 'Mở mục Lịch học để xem chế độ Ngày / Tuần / Tháng. Mọi thay đổi về phòng, giờ học hoặc giáo viên dạy thay đều được cập nhật đồng bộ trên lịch và gửi thông báo.',
    keywords: ['lịch học', 'thời khóa biểu', 'đổi phòng', 'đổi giờ'],
  },
  {
    id: 'faq-tuition',
    topic: 'Học phí',
    category: 'PAYMENT',
    question: 'Học phí khóa học thay đổi có ảnh hưởng đến ghi danh cũ không?',
    answer: 'Không. Học phí được chốt riêng tại thời điểm ghi danh; mọi khoản ưu đãi hoặc điều chỉnh đều được lưu vết tách biệt khỏi giá niêm yết mới.',
    keywords: ['học phí', 'công nợ', 'ưu đãi', 'giá'],
  },
  {
    id: 'faq-payment',
    topic: 'Thanh toán',
    category: 'PAYMENT',
    question: 'Hệ thống hỗ trợ những phương thức thanh toán học phí nào?',
    answer: 'Học viên và phụ huynh được liên kết có thể đóng tại trung tâm, quét mã chuyển khoản VietQR (NAPAS 247) để nhân viên đối soát sao kê, hoặc thanh toán qua VNPAY Sandbox.',
    keywords: ['thanh toán', 'vietqr', 'qr', 'vnpay', 'chuyển khoản'],
  },
  {
    id: 'faq-leave',
    topic: 'Nghỉ học',
    category: 'ATTENDANCE',
    question: 'Cách gửi đơn xin nghỉ học có phép?',
    answer: 'Mở mục Xin nghỉ học (hoặc Xin nghỉ cho con với tài khoản phụ huynh), chọn buổi học sắp diễn ra và nhập lý do. Sau khi nhân viên duyệt, trạng thái điểm danh buổi đó ghi nhận vắng có phép.',
    keywords: ['xin nghỉ', 'nghỉ học', 'có phép', 'vắng'],
  },
  {
    id: 'faq-makeup',
    topic: 'Học bù',
    category: 'ATTENDANCE',
    question: 'Điều kiện để đăng ký học bù là gì?',
    answer: 'Buổi vắng trong vòng 30 ngày gần nhất và chưa vượt hạn mức học bù. Chọn buổi đích cùng nội dung còn chỗ trống để nhân viên duyệt và giáo viên điểm danh riêng buổi bù.',
    keywords: ['học bù', 'buổi bù', 'vắng'],
  },
  {
    id: 'faq-certificate',
    topic: 'Chứng nhận',
    category: 'LEARNING',
    question: 'Khi nào được cấp chứng nhận hoàn thành và cách xác minh mã?',
    answer: 'Chứng nhận nội bộ của Lexis Academy được cấp cho ghi danh đã xác nhận thuộc lớp đã hoàn thành. Bấm Xác minh chứng nhận để xem thông tin hợp lệ hoặc mở bản in công khai.',
    keywords: ['chứng nhận', 'xác minh', 'hoàn thành'],
  },
  {
    id: 'faq-bug',
    topic: 'Báo lỗi',
    category: 'OTHER',
    question: 'Gặp lỗi hiển thị hoặc lỗi thao tác trên website thì báo cho ai?',
    answer: 'Chọn chủ đề Tài khoản / Hệ thống hoặc mô tả rõ màn hình đang mở và gửi yêu cầu hỗ trợ. Hệ thống sẽ tự động điều phối yêu cầu kỹ thuật tới Quản trị viên xử lý.',
    keywords: ['báo lỗi', 'lỗi', 'kỹ thuật', 'bug', 'không mở được'],
  },
]

export function searchCuratedFaq(query: string): SupportFaqItem[] {
  const q = query.trim().toLocaleLowerCase('vi')
  if (!q) return CURATED_SUPPORT_FAQ
  return CURATED_SUPPORT_FAQ.filter((item) => {
    const haystack = `${item.topic} ${item.question} ${item.answer} ${item.keywords.join(' ')}`.toLocaleLowerCase('vi')
    return haystack.includes(q)
  })
}
