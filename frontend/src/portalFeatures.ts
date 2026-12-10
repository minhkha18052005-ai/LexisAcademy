export type PortalPage =
  | 'dashboard'
  | 'role-dashboard'
  | 'student-classes'
  | 'student-enrollments'
  | 'student-class-transfers'
  | 'student-attendance'
  | 'student-payments'
  | 'staff-programs'
  | 'staff-admissions'
  | 'staff-courses'
  | 'staff-classes'
  | 'staff-rooms'
  | 'staff-teachers'
  | 'staff-enrollments'
  | 'staff-class-transfers'
  | 'staff-payments'
  | 'staff-payment-reports'
  | 'staff-tuition-balances'
  | 'staff-admission-reports'
  | 'staff-academic-reports'
  | 'staff-data-integrity'
  | 'staff-parents'
  | 'teacher-classes'
  | 'teacher-attendance'
  | 'schedule-calendar'
  | 'session-operations'
  | 'teacher-session-requests'
  | 'parent-overview'
  | 'parent-enrollments'
  | 'parent-class-transfers'
  | 'parent-payments'
  | 'parent-attendance'
  | 'account-security'
  | 'student-grades'
  | 'teacher-grades'
  | 'teacher-learning'
  | 'staff-learning'
  | 'student-learning'
  | 'parent-learning'
  | 'staff-certificates'
  | 'staff-course-reviews'
  | 'student-certificates'
  | 'student-course-reviews'
  | 'parent-certificates'
  | 'parent-grades'
  | 'admin-overview'
  | 'action-center'
  | 'admin-accounts'
  | 'admin-audit-logs'
  | 'notifications'
  | 'student-leave-requests'
  | 'parent-leave-requests'
  | 'staff-leave-requests'
  | 'student-makeup-requests'
  | 'parent-makeup-requests'
  | 'staff-makeup-requests'
  | 'teacher-makeup-attendance'
  | 'quick-help'
  | 'support-center'
  | 'class-hub'

export type PortalFeature = {
  page: Exclude<PortalPage, 'dashboard'>
  icon: string
  title: string
  description: string
  group: string
}

const staffFeatures: PortalFeature[] = [
  { page: 'staff-admissions', icon: 'admissions', title: 'Tuyển sinh và tư vấn', description: 'Theo dõi người quan tâm, tư vấn, học thử, đánh giá đầu vào và ghi danh.', group: 'TUYỂN SINH' },
  { page: 'staff-programs', icon: 'programs', title: 'Chương trình đào tạo', description: 'Tạo và quản lý các lộ trình đào tạo của trung tâm.', group: 'ĐÀO TẠO' },
  { page: 'staff-courses', icon: 'courses', title: 'Khóa học', description: 'Tạo khóa học và quản lý trạng thái tuyển sinh.', group: 'ĐÀO TẠO' },
  { page: 'staff-classes', icon: 'classes', title: 'Lớp học & phân công', description: 'Tạo lớp, cập nhật lịch và phân công giáo viên.', group: 'ĐÀO TẠO' },
  { page: 'staff-rooms', icon: 'rooms', title: 'Phòng học', description: 'Quản lý mã phòng, tên phòng và sức chứa để xếp lịch lớp.', group: 'ĐÀO TẠO' },
  { page: 'staff-teachers', icon: 'teachers', title: 'Tài khoản giáo viên', description: 'Tạo tài khoản và xem danh sách giáo viên đang hoạt động.', group: 'ĐÀO TẠO' },
  { page: 'staff-enrollments', icon: 'enrollments', title: 'Ghi danh', description: 'Xem và xác nhận yêu cầu ghi danh của học viên.', group: 'HỌC VỤ & PHÊ DUYỆT' },
  { page: 'staff-learning', icon: 'learning', title: 'Học liệu và bài tập', description: 'Quản lý tài liệu lớp, bài tập đã giao và tiến độ nộp bài.', group: 'HỌC TẬP & BÁO CÁO' },
  { page: 'staff-class-transfers', icon: 'transfers', title: 'Chuyển lớp', description: 'Rà soát điều kiện, duyệt hoặc từ chối yêu cầu và giữ nguyên lịch sử ghi danh cũ.', group: 'HỌC VỤ & PHÊ DUYỆT' },
  { page: 'schedule-calendar', icon: 'schedule', title: 'Lịch điều hành', description: 'Xem lịch dự kiến các lớp, giáo viên và phòng học theo tháng, tuần hoặc ngày.', group: 'LỊCH & BUỔI HỌC' },
  { page: 'session-operations', icon: 'sessions', title: 'Điều hành buổi học', description: 'Lên lịch, đổi lịch, hoãn hoặc hủy buổi; xem lịch sử và xử lý đề xuất giáo viên.', group: 'LỊCH & BUỔI HỌC' },
  { page: 'staff-payments', icon: 'payments', title: 'Thu học phí', description: 'Ghi nhận khoản học phí trung tâm đã thu trực tiếp và theo dõi VNPAY Sandbox.', group: 'TÀI CHÍNH' },
  { page: 'staff-leave-requests', icon: 'leave', title: 'Duyệt đơn nghỉ học', description: 'Xem và xử lý đơn xin nghỉ gắn với buổi học thực tế.', group: 'HỌC VỤ & PHÊ DUYỆT' },
  { page: 'staff-makeup-requests', icon: 'makeup', title: 'Duyệt học bù', description: 'Kiểm tra điều kiện, sức chứa và lịch trước khi duyệt buổi học bù.', group: 'HỌC VỤ & PHÊ DUYỆT' },
  { page: 'staff-payment-reports', icon: 'reports', title: 'Báo cáo học phí', description: 'Thống kê khoản thu ngoại tuyến và VNPAY Sandbox theo khoảng ngày và lớp học.', group: 'HỌC TẬP & BÁO CÁO' },
  { page: 'staff-tuition-balances', icon: 'tuition', title: 'Đối chiếu công nợ', description: 'Tra cứu học phí, ưu đãi, khoản đã thu, phiếu đang chờ và số dư còn phải thu.', group: 'TÀI CHÍNH' },
  { page: 'staff-admission-reports', icon: 'reports', title: 'Báo cáo tuyển sinh', description: 'Theo dõi trạng thái, lượt hoạt động và nguồn quan tâm trong kỳ.', group: 'HỌC TẬP & BÁO CÁO' },
  { page: 'staff-academic-reports', icon: 'reports', title: 'Báo cáo đào tạo', description: 'Theo dõi sĩ số, chuyên cần, bài tập/quiz LMS và học phí theo từng lớp.', group: 'HỌC TẬP & BÁO CÁO' },
  { page: 'staff-data-integrity', icon: 'integrity', title: 'Kiểm tra dữ liệu', description: 'Phát hiện buổi học bị trùng để rà soát mà không tự thay đổi dữ liệu.', group: 'GIÁM SÁT HỆ THỐNG' },
  { page: 'staff-parents', icon: 'parents', title: 'Tài khoản phụ huynh', description: 'Tạo phụ huynh và liên kết với hồ sơ học viên.', group: 'HỌC VỤ & PHÊ DUYỆT' },
  { page: 'staff-certificates', icon: 'certificates', title: 'Chứng nhận hoàn thành', description: 'Cấp và tra cứu chứng nhận nội bộ cho học viên của lớp đã hoàn thành.', group: 'HỌC TẬP & BÁO CÁO' },
  { page: 'staff-course-reviews', icon: 'reviews', title: 'Đánh giá khóa học', description: 'Theo dõi phản hồi của học viên về các lớp đã hoàn thành.', group: 'HỌC TẬP & BÁO CÁO' },
]

const studentFeatures: PortalFeature[] = [
  { page: 'schedule-calendar', icon: 'schedule', title: 'Lịch học', description: 'Xem thời khóa biểu các lớp đã xác nhận theo tháng, tuần hoặc ngày.', group: 'TỔNG QUAN' },
  { page: 'student-classes', icon: 'classes', title: 'Tìm lớp học', description: 'Xem các lớp đang mở và gửi yêu cầu ghi danh.', group: 'ĐĂNG KÝ & GHI DANH' },
  { page: 'student-enrollments', icon: 'enrollments', title: 'Ghi danh của tôi', description: 'Theo dõi trạng thái các yêu cầu và lớp đã đăng ký.', group: 'ĐĂNG KÝ & GHI DANH' },
  { page: 'student-class-transfers', icon: 'transfers', title: 'Chuyển lớp', description: 'Xem lớp phù hợp và gửi yêu cầu chuyển từ lớp đang học.', group: 'CHUYÊN CẦN & ĐƠN TỪ' },
  { page: 'student-attendance', icon: 'attendance', title: 'Điểm danh', description: 'Xem lịch sử có mặt, vắng, trễ và xuất CSV.', group: 'CHUYÊN CẦN & ĐƠN TỪ' },
  { page: 'student-leave-requests', icon: 'leave', title: 'Xin nghỉ học', description: 'Gửi đơn nghỉ cho buổi học sắp tới và theo dõi kết quả duyệt.', group: 'CHUYÊN CẦN & ĐƠN TỪ' },
  { page: 'student-makeup-requests', icon: 'makeup', title: 'Học bù', description: 'Chọn buổi vắng đủ điều kiện và gửi yêu cầu học bù.', group: 'CHUYÊN CẦN & ĐƠN TỪ' },
  { page: 'student-grades', icon: 'grades', title: 'Kết quả học tập', description: 'Xem điểm và nhận xét được giáo viên ghi nhận.', group: 'LỚP & LMS' },
  { page: 'student-learning', icon: 'learning', title: 'Tài liệu và bài tập', description: 'Tải tài liệu, xem hạn nộp và nộp bài cho lớp đang học.', group: 'LỚP & LMS' },
  { page: 'student-payments', icon: 'payments', title: 'Học phí', description: 'Xem phiếu thanh toán và hướng dẫn thanh toán tại trung tâm.', group: 'HỌC PHÍ' },
  { page: 'student-certificates', icon: 'certificates', title: 'Chứng nhận của tôi', description: 'Xem mã xác minh các chứng nhận hoàn thành đã được cấp.', group: 'CHỨNG NHẬN & HỖ TRỢ' },
  { page: 'student-course-reviews', icon: 'reviews', title: 'Đánh giá khóa học', description: 'Gửi hoặc cập nhật nhận xét sau khi hoàn thành lớp học.', group: 'CHỨNG NHẬN & HỖ TRỢ' },
]

const teacherFeatures: PortalFeature[] = [
  { page: 'schedule-calendar', icon: 'schedule', title: 'Lịch giảng dạy', description: 'Xem thời khóa biểu của các lớp được phân công theo tháng, tuần hoặc ngày.', group: 'TỔNG QUAN' },
  { page: 'teacher-classes', icon: 'classes', title: 'Lớp được phân công', description: 'Xem thông tin các lớp và danh sách học viên đã xác nhận.', group: 'LỚP & ĐIỂM DANH' },
  { page: 'teacher-attendance', icon: 'attendance', title: 'Điểm danh', description: 'Tạo buổi học, ghi nhận trạng thái và xuất danh sách điểm danh.', group: 'LỚP & ĐIỂM DANH' },
  { page: 'teacher-session-requests', icon: 'sessions', title: 'Đề xuất lịch buổi học', description: 'Báo vắng hoặc đề xuất đổi lịch buổi được phân công, theo dõi kết quả xử lý.', group: 'ĐỀ XUẤT LỊCH' },
  { page: 'teacher-makeup-attendance', icon: 'makeup', title: 'Điểm danh học bù', description: 'Xem các buổi học bù được duyệt trong lớp phụ trách và ghi nhận có mặt.', group: 'LỚP & ĐIỂM DANH' },
  { page: 'teacher-grades', icon: 'grades', title: 'Kết quả học tập', description: 'Ghi và cập nhật điểm cho học viên thuộc lớp được phân công.', group: 'HỌC LIỆU & ĐIỂM' },
  { page: 'teacher-learning', icon: 'learning', title: 'Học liệu và bài tập', description: 'Đăng tài liệu, giao bài, xem bài nộp và chấm theo lớp được phân công.', group: 'HỌC LIỆU & ĐIỂM' },
]

const parentFeatures: PortalFeature[] = [
  { page: 'schedule-calendar', icon: 'schedule', title: 'Lịch học của con', description: 'Theo dõi lịch học định kỳ của các con được liên kết với tài khoản.', group: 'LỊCH HỌC & CHUYÊN CẦN' },
  { page: 'parent-overview', icon: 'family', title: 'Tổng quan gia đình', description: 'Theo dõi nhanh tình hình học tập và học phí của các con được liên kết.', group: 'TỔNG QUAN' },
  { page: 'parent-enrollments', icon: 'enrollments', title: 'Lộ trình học của con', description: 'Theo dõi các lớp trung tâm đã tiếp nhận cho từng con.', group: 'LỊCH HỌC & CHUYÊN CẦN' },
  { page: 'parent-class-transfers', icon: 'transfers', title: 'Chuyển lớp cho con', description: 'Chọn lớp đang học của con, gửi và theo dõi yêu cầu chuyển lớp.', group: 'ĐƠN TỪ & CHUYỂN LỚP' },
  { page: 'parent-payments', icon: 'payments', title: 'Học phí gia đình', description: 'Theo dõi phiếu thu theo từng con và lớp học.', group: 'HỌC PHÍ' },
  { page: 'parent-attendance', icon: 'attendance', title: 'Chuyên cần của con', description: 'Theo dõi các buổi học, tình trạng có mặt và nghỉ học.', group: 'LỊCH HỌC & CHUYÊN CẦN' },
  { page: 'parent-leave-requests', icon: 'leave', title: 'Xin nghỉ cho con', description: 'Gửi và theo dõi đơn nghỉ cho các con được liên kết.', group: 'ĐƠN TỪ & CHUYỂN LỚP' },
  { page: 'parent-makeup-requests', icon: 'makeup', title: 'Học bù cho con', description: 'Đăng ký buổi học bù phù hợp cho học viên được liên kết.', group: 'ĐƠN TỪ & CHUYỂN LỚP' },
  { page: 'parent-grades', icon: 'grades', title: 'Kết quả học tập của con', description: 'Xem điểm và nhận xét của giáo viên cho từng con.', group: 'KẾT QUẢ & LMS' },
  { page: 'parent-learning', icon: 'learning', title: 'Học liệu và bài tập của con', description: 'Theo dõi tài liệu đã công bố, hạn nộp, trạng thái nộp và điểm của con.', group: 'KẾT QUẢ & LMS' },
  { page: 'parent-certificates', icon: 'certificates', title: 'Chứng nhận của con', description: 'Theo dõi chứng nhận nội bộ của học viên được liên kết với tài khoản.', group: 'CHỨNG NHẬN & HỖ TRỢ' },
]

function makeSharedFeature(
  page: 'account-security' | 'notifications' | 'quick-help' | 'support-center',
  group: string,
): PortalFeature {
  if (page === 'account-security') {
    return { page, icon: 'security', title: 'Hồ sơ & Cài đặt', description: 'Cập nhật hồ sơ cá nhân, đổi mật khẩu, chọn giao diện và đăng xuất.', group }
  }
  if (page === 'notifications') {
    return { page, icon: 'notifications', title: 'Thông báo', description: 'Theo dõi cập nhật liên quan đến ghi danh, học phí, điểm danh, kết quả và phân công.', group }
  }
  if (page === 'quick-help') {
    return { page, icon: 'help', title: 'Hướng dẫn nhanh', description: 'Xem quy trình thao tác và cách xử lý các trạng thái thường gặp theo vai trò của bạn.', group }
  }
  return { page, icon: 'support', title: 'Yêu cầu hỗ trợ', description: 'Gửi câu hỏi, theo dõi trao đổi và xem trạng thái xử lý theo tài khoản của bạn.', group }
}

const adminOverviewFeature: PortalFeature = {
  page: 'admin-overview',
  icon: 'overview',
  title: 'Tổng quan trung tâm',
  description: 'Theo dõi tài khoản, khóa học, lớp, chuyên cần, kết quả, học phí và việc đang chờ xử lý.',
  group: 'TỔNG QUAN',
}

const actionCenterFeature: PortalFeature = {
  page: 'action-center',
  icon: 'inbox',
  title: 'Trung tâm công việc',
  description: 'Tập trung các yêu cầu ghi danh, phiếu học phí và điểm đánh giá còn thiếu theo quyền của bạn.',
  group: 'TỔNG QUAN',
}

const adminAccountsFeature: PortalFeature = {
  page: 'admin-accounts',
  icon: 'accounts',
  title: 'Tài khoản người dùng',
  description: 'Tra cứu vai trò và quản lý trạng thái tài khoản trong hệ thống.',
  group: 'QUẢN LÝ TÀI KHOẢN',
}

const adminAuditLogsFeature: PortalFeature = {
  page: 'admin-audit-logs',
  icon: 'audit',
  title: 'Nhật ký thao tác',
  description: 'Tra cứu các thay đổi gần đây do người dùng đã đăng nhập thực hiện.',
  group: 'GIÁM SÁT HỆ THỐNG',
}

const roleDashboardFeature: PortalFeature = {
  page: 'role-dashboard',
  icon: 'dashboard',
  title: 'Tổng quan',
  description: 'Tổng quan lịch học, lớp đào tạo và công việc.',
  group: 'TỔNG QUAN',
}

function makeClassHubFeature(group: string): PortalFeature {
  return {
    page: 'class-hub',
    icon: 'class-hub',
    title: 'Hồ sơ lớp học',
    description: 'Xem tổng quan lớp, thành viên theo quyền, lịch học, học liệu, điểm danh và kết quả.',
    group,
  }
}

export function getFeatures(role: string): PortalFeature[] {
  if (role === 'ADMIN') {
    const adminStaffMapped = staffFeatures.map((f) => {
      if (f.group === 'TUYỂN SINH' || f.group === 'LỊCH & BUỔI HỌC' || f.group === 'HỌC VỤ & PHÊ DUYỆT') {
        return { ...f, group: 'ĐÀO TẠO & VẬN HÀNH' }
      }
      if (f.group === 'ĐÀO TẠO') return { ...f, group: 'ĐÀO TẠO & VẬN HÀNH' }
      if (f.group === 'TÀI CHÍNH' || f.group === 'HỌC TẬP & BÁO CÁO') return { ...f, group: 'BÁO CÁO & TÀI CHÍNH' }
      return f
    })
    return [
      roleDashboardFeature,
      actionCenterFeature,
      adminOverviewFeature,
      adminAccountsFeature,
      adminAuditLogsFeature,
      makeClassHubFeature('ĐÀO TẠO & VẬN HÀNH'),
      ...adminStaffMapped,
      makeSharedFeature('notifications', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('support-center', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('quick-help', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('account-security', 'HỖ TRỢ & TÀI KHOẢN'),
    ]
  }
  if (role === 'TRAINING_STAFF') {
    return [
      roleDashboardFeature,
      actionCenterFeature,
      makeClassHubFeature('ĐÀO TẠO'),
      ...staffFeatures,
      makeSharedFeature('notifications', 'HỌC TẬP & BÁO CÁO'),
      makeSharedFeature('support-center', 'HỌC TẬP & BÁO CÁO'),
      makeSharedFeature('quick-help', 'HỌC TẬP & BÁO CÁO'),
      makeSharedFeature('account-security', 'HỌC TẬP & BÁO CÁO'),
    ]
  }
  if (role === 'STUDENT') {
    return [
      roleDashboardFeature,
      makeClassHubFeature('LỚP & LMS'),
      ...studentFeatures,
      makeSharedFeature('notifications', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('support-center', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('quick-help', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('account-security', 'CHỨNG NHẬN & HỖ TRỢ'),
    ]
  }
  if (role === 'TEACHER') {
    return [
      roleDashboardFeature,
      actionCenterFeature,
      makeClassHubFeature('LỚP & ĐIỂM DANH'),
      ...teacherFeatures,
      makeSharedFeature('notifications', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('support-center', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('quick-help', 'HỖ TRỢ & TÀI KHOẢN'),
      makeSharedFeature('account-security', 'HỖ TRỢ & TÀI KHOẢN'),
    ]
  }
  if (role === 'PARENT') {
    return [
      roleDashboardFeature,
      makeClassHubFeature('LỊCH HỌC & CHUYÊN CẦN'),
      ...parentFeatures,
      makeSharedFeature('notifications', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('support-center', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('quick-help', 'CHỨNG NHẬN & HỖ TRỢ'),
      makeSharedFeature('account-security', 'CHỨNG NHẬN & HỖ TRỢ'),
    ]
  }
  return []
}

export function getRoleLabel(role: string) {
  const labels: Record<string, string> = {
    ADMIN: 'Quản trị viên',
    TRAINING_STAFF: 'Nhân viên đào tạo',
    TEACHER: 'Giáo viên',
    STUDENT: 'Học viên',
    PARENT: 'Phụ huynh',
  }
  return labels[role] ?? role
}
