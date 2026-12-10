import type { SupportRole } from './support'

export type SupportFaq = {
  id: string
  roles: SupportRole[]
  question: string
  answer: string
}

const allRoles: SupportRole[] = ['ADMIN', 'TRAINING_STAFF', 'TEACHER', 'STUDENT', 'PARENT']

const faqs: SupportFaq[] = [
  {
    id: 'support-details',
    roles: allRoles,
    question: 'Tôi nên ghi gì khi gửi yêu cầu hỗ trợ?',
    answer: 'Chọn chủ đề gần nhất, nêu trang hoặc lớp liên quan và mô tả bước gây ra vấn đề. Không gửi mật khẩu, mã xác thực, thông tin thẻ hoặc bí mật thanh toán.',
  },
  {
    id: 'support-status',
    roles: allRoles,
    question: 'Tôi theo dõi phản hồi và trạng thái ở đâu?',
    answer: 'Mở trang Yêu cầu hỗ trợ để xem lịch sử trao đổi và trạng thái mới nhất. Khi cần trao đổi tiếp, trả lời ngay trong yêu cầu cũ để giữ nguyên ngữ cảnh.',
  },
  {
    id: 'support-schedule',
    roles: ['TEACHER', 'STUDENT', 'PARENT'],
    question: 'Vì sao lịch học vừa thay đổi chưa xuất hiện?',
    answer: 'Lịch hiển thị theo buổi học đã được trung tâm cập nhật. Hãy tải lại trang Lịch học; nếu buổi vẫn thiếu hoặc sai, gửi yêu cầu với mã lớp và ngày học liên quan.',
  },
  {
    id: 'support-learning',
    roles: ['TEACHER', 'STUDENT', 'PARENT'],
    question: 'Khi nào học viên thấy điểm bài tập hoặc bài kiểm tra?',
    answer: 'Học viên xem được điểm sau khi giáo viên công bố kết quả. Phụ huynh chỉ xem thông tin học tập của học viên đã liên kết với tài khoản.',
  },
  {
    id: 'support-parent-link',
    roles: ['PARENT'],
    question: 'Tôi không thấy hồ sơ của con trong cổng phụ huynh, cần làm gì?',
    answer: 'Cổng chỉ hiển thị học viên đã được trung tâm liên kết với tài khoản phụ huynh. Gửi yêu cầu hỗ trợ để nhân viên kiểm tra mối liên kết; không dùng tài khoản của học viên để thay thế.',
  },
  {
    id: 'support-teacher-class',
    roles: ['TEACHER'],
    question: 'Tôi không thấy một lớp trong danh sách được phân công?',
    answer: 'Danh sách lớp dựa trên phân công giảng dạy hiện có. Gửi mã lớp và thời gian dự kiến để nhân viên đào tạo kiểm tra phân công.',
  },
  {
    id: 'support-staff-internal',
    roles: ['ADMIN', 'TRAINING_STAFF'],
    question: 'Ghi chú nội bộ khác phản hồi người gửi như thế nào?',
    answer: 'Ghi chú nội bộ chỉ dành cho nhân viên và không được trả về cho người gửi. Dùng phản hồi thông thường khi nội dung cần hiển thị trong lịch sử của người gửi.',
  },
]

export function getSupportFaqs(role: SupportRole) {
  return faqs.filter((faq) => faq.roles.includes(role))
}
