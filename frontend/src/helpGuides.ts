import type { PortalPage } from './portalFeatures'

export type HelpGuide = {
  title: string
  summary: string
  pages: PortalPage[]
  steps: string[]
  note?: string
}

const commonGuides: HelpGuide[] = [
  {
    title: 'Thông báo và cài đặt riêng',
    summary: 'Theo dõi thay đổi liên quan đến tài khoản và chọn loại thông báo muốn nhận.',
    pages: ['notifications'],
    steps: [
      'Mở Thông báo để xem nội dung, thời điểm và trạng thái đã đọc.',
      'Dùng bộ lọc chỉ chưa đọc hoặc đánh dấu từng mục/tất cả đã đọc.',
      'Trong phần tùy chọn ở cuối trang, bật hoặc tắt từng loại thông báo; cài đặt được lưu theo tài khoản.',
    ],
  },
  {
    title: 'Tìm nhanh chức năng',
    summary: 'Đi tới trang bạn được phép sử dụng mà không phải dò toàn bộ menu.',
    pages: ['quick-help'],
    steps: [
      'Nhấn Ctrl+K hoặc mở biểu tượng tìm kiếm trên thanh đầu trang.',
      'Nhập ít nhất hai ký tự; kết quả và phạm vi hiển thị phụ thuộc vai trò của tài khoản.',
      'Chọn kết quả để mở chức năng tương ứng. Nếu không có kết quả, thử mã lớp hoặc tên khóa học.',
    ],
  },
  {
    title: 'Bảo mật tài khoản',
    summary: 'Cập nhật hồ sơ cơ bản và đổi mật khẩu đăng nhập.',
    pages: ['account-security'],
    steps: [
      'Mở Bảo mật tài khoản từ menu.',
      'Kiểm tra thông tin hồ sơ và nhập mật khẩu hiện tại khi đổi mật khẩu.',
      'Lưu thay đổi và đăng nhập lại nếu phiên hiện tại hết hạn.',
    ],
    note: 'Không chia sẻ mật khẩu hoặc mã xác thực cho người khác.',
  },
]

const guidesByRole: Record<string, HelpGuide[]> = {
  ADMIN: [
    {
      title: 'Theo dõi hoạt động trung tâm',
      summary: 'Xem tổng quan, việc đang chờ và dữ liệu vận hành.',
      pages: ['admin-overview', 'action-center'],
      steps: [
        'Mở Tổng quan trung tâm để xem số liệu tổng hợp từ dữ liệu hiện có.',
        'Mở Trung tâm công việc để xử lý ghi danh, phiếu học phí ngoại tuyến hoặc đơn nghỉ đang chờ.',
        'Mở Báo cáo đào tạo, Báo cáo học phí hoặc Kiểm tra dữ liệu để đối chiếu chi tiết.',
      ],
      note: 'Phiếu học phí chỉ được ghi nhận sau khi trung tâm đã thực nhận tiền.',
    },
    {
      title: 'Quản lý chương trình, khóa học và lớp',
      summary: 'Thiết lập dữ liệu đào tạo theo thứ tự để tránh lớp thiếu liên kết.',
      pages: ['staff-programs', 'staff-courses', 'staff-classes', 'staff-rooms', 'staff-teachers'],
      steps: [
        'Tạo hoặc kiểm tra Chương trình đào tạo trước khi mở Khóa học.',
        'Tạo Lớp học từ khóa phù hợp, sau đó cấu hình lịch, sức chứa, phòng và giáo viên.',
        'Kiểm tra trạng thái lớp và lịch trước khi mở ghi danh.',
      ],
    },
    {
      title: 'Quản lý tài khoản và truy vết',
      summary: 'Quản lý quyền truy cập và xem dấu vết thao tác quản trị.',
      pages: ['admin-accounts', 'admin-audit-logs', 'staff-parents'],
      steps: [
        'Dùng Tài khoản người dùng để tra cứu vai trò hoặc trạng thái tài khoản.',
        'Dùng Tài khoản phụ huynh để tạo hồ sơ và liên kết học viên khi có yêu cầu hợp lệ.',
        'Mở Nhật ký thao tác để tra cứu các yêu cầu đã ghi nhận; trang này chỉ đọc.',
      ],
      note: 'Cấp mật khẩu ban đầu an toàn cho đúng chủ tài khoản; không gửi thông tin đăng nhập trong nhóm chat.',
    },
    {
      title: 'Xử lý yêu cầu học viên',
      summary: 'Xác nhận ghi danh, xử lý đơn nghỉ/chuyển lớp và theo dõi khoản thu ngoại tuyến.',
      pages: ['staff-enrollments', 'staff-leave-requests', 'staff-class-transfers', 'staff-payments'],
      steps: [
        'Kiểm tra thông tin lớp và chỗ trống trước khi xác nhận ghi danh.',
        'Xem lý do và buổi học trong trang Duyệt đơn nghỉ; chỉ duyệt hoặc từ chối đơn còn chờ.',
        'Trong Chuyển lớp, rà lịch, sĩ số và khoản thu; chỉ ADMIN xử lý chuyển khác khóa hoặc đã có khoản thu thành công.',
        'Mở Thu học phí và ghi nhận đúng phiếu sau khi trung tâm đã nhận tiền.',
      ],
    },
    ...commonGuides,
  ],
  TRAINING_STAFF: [
    {
      title: 'Thiết lập lớp học',
      summary: 'Tạo dữ liệu đào tạo theo thứ tự chương trình, khóa học rồi lớp.',
      pages: ['staff-programs', 'staff-courses', 'staff-classes', 'staff-rooms', 'staff-teachers'],
      steps: [
        'Kiểm tra chương trình đào tạo đang hoạt động rồi tạo hoặc cập nhật khóa học.',
        'Tạo lớp từ khóa học, thiết lập lịch, sĩ số tối đa, phòng và giáo viên.',
        'Mở lịch điều hành để kiểm tra lớp trước khi tiếp nhận ghi danh.',
      ],
    },
    {
      title: 'Xử lý ghi danh, xin nghỉ và chuyển lớp',
      summary: 'Dùng hàng đợi để giải quyết các yêu cầu đang chờ theo đúng trình tự.',
      pages: ['action-center', 'staff-enrollments', 'staff-leave-requests', 'staff-class-transfers'],
      steps: [
        'Mở Trung tâm công việc để xem số yêu cầu cần xử lý.',
        'Kiểm tra điều kiện lớp trước khi xác nhận hoặc từ chối ghi danh.',
        'Với đơn xin nghỉ, xem buổi thực tế và lý do; quyết định chỉ áp dụng cho đơn đang chờ.',
        'Với chuyển lớp, xác minh lịch và chỗ trống; yêu cầu có học phí đã thu cần ADMIN đối soát.',
      ],
    },
    {
      title: 'Thu học phí và đối chiếu',
      summary: 'Phân biệt phiếu chờ thu với khoản đã được trung tâm xác nhận.',
      pages: ['staff-payments', 'staff-payment-reports', 'staff-tuition-balances'],
      steps: [
        'Mở Phiếu chờ ghi nhận và đối chiếu người học, lớp, số tiền.',
        'Chỉ bấm ghi nhận sau khi đã thực nhận tiền tại trung tâm.',
        'Dùng Báo cáo học phí để lọc khoảng ngày và đối chiếu giao dịch đã lưu.',
        'Dùng Đối chiếu công nợ để xem số dư của từng ghi danh; phiếu đang chờ chưa được tính là tiền đã thu.',
      ],
      note: 'Thanh toán trực tuyến VNPAY đang được hoãn; không xem trang trả về của cổng là bằng chứng đã thu tiền.',
    },
    {
      title: 'Tài khoản phụ huynh và báo cáo',
      summary: 'Liên kết đúng hồ sơ gia đình và kiểm tra dữ liệu vận hành.',
      pages: ['staff-parents', 'staff-academic-reports', 'staff-data-integrity'],
      steps: [
        'Tạo hoặc tìm tài khoản phụ huynh trong trang Tài khoản phụ huynh.',
        'Chọn đúng học viên để tạo liên kết; kiểm tra dữ liệu sau khi lưu.',
        'Dùng Báo cáo đào tạo và Kiểm tra dữ liệu để rà sĩ số, chuyên cần, kết quả và bản ghi cần xem xét.',
      ],
    },
    ...commonGuides,
  ],
  TEACHER: [
    {
      title: 'Lớp được phân công và lịch dạy',
      summary: 'Kiểm tra lớp, học viên đã được xác nhận và buổi học thực tế.',
      pages: ['teacher-classes', 'schedule-calendar'],
      steps: [
        'Mở Lớp được phân công để xem các lớp và học viên được phép truy cập.',
        'Xem lịch giảng dạy để biết buổi dự kiến; buổi thực tế được tạo trong phần điểm danh.',
        'Nếu lớp không xuất hiện, nhờ nhân viên kiểm tra phân công thay vì tự mở lớp khác.',
      ],
    },
    {
      title: 'Điểm danh một buổi học',
      summary: 'Tạo đúng buổi thực tế rồi lưu trạng thái chuyên cần của học viên.',
      pages: ['teacher-attendance'],
      steps: [
        'Chọn lớp được phân công và tạo buổi theo ngày thực tế.',
        'Chọn trạng thái cho từng học viên; rà lại trước khi lưu.',
        'Mở lại buổi để kiểm tra dữ liệu đã ghi nhận.',
      ],
      note: 'Không tạo nhiều buổi cùng lớp/ngày; nếu đã điểm danh, kiểm tra buổi hiện có trước.',
    },
    {
      title: 'Tạo đánh giá và nhập điểm',
      summary: 'Ghi điểm cho lớp mình phụ trách và kiểm tra lại sau khi lưu.',
      pages: ['teacher-grades', 'action-center'],
      steps: [
        'Chọn lớp được phân công và tạo bài đánh giá phù hợp.',
        'Nhập điểm cho học viên đã xác nhận ghi danh; không nhập thay cho lớp khác.',
        'Mở Trung tâm công việc để xem lớp còn thiếu đánh giá/điểm theo các nguồn dữ liệu hiện có.',
      ],
    },
    ...commonGuides,
  ],
  STUDENT: [
    {
      title: 'Tìm lớp và theo dõi ghi danh',
      summary: 'Chọn lớp phù hợp rồi chờ trung tâm xác nhận ghi danh.',
      pages: ['student-classes', 'student-enrollments', 'schedule-calendar'],
      steps: [
        'Mở Tìm lớp học và kiểm tra khóa học, cấp độ, lịch, ngày bắt đầu và số chỗ.',
        'Gửi yêu cầu ghi danh một lần rồi theo dõi trạng thái trong Ghi danh của tôi.',
        'Chỉ sau khi được xác nhận mới theo dõi đầy đủ lịch lớp và tạo phiếu học phí.',
      ],
    },
    {
      title: 'Điểm danh, xin nghỉ và chuyển lớp',
      summary: 'Theo dõi buổi học thực tế và gửi yêu cầu nghỉ trước buổi phù hợp.',
      pages: ['student-attendance', 'student-leave-requests', 'student-class-transfers'],
      steps: [
        'Mở Điểm danh để xem các buổi và trạng thái đã ghi nhận.',
        'Nếu cần nghỉ, chọn buổi thực tế sắp diễn ra, nhập lý do rõ ràng và gửi đơn.',
        'Theo dõi lịch sử đơn; trạng thái chuyên cần chỉ đổi sau khi nhân viên duyệt theo quy tắc hệ thống.',
        'Nếu lịch lớp không còn phù hợp, gửi yêu cầu trong Chuyển lớp; điểm danh, điểm và khoản thu cũ vẫn gắn với lớp cũ.',
      ],
      note: 'Nếu trạng thái đã ghi nhận có mặt hoặc đi muộn, hệ thống không nhận đơn nghỉ cho buổi đó.',
    },
    {
      title: 'Học phí và kết quả',
      summary: 'Kiểm tra phiếu, trạng thái thu tiền và kết quả đã được ghi nhận.',
      pages: ['student-payments', 'student-grades'],
      steps: [
        'Mở Học phí để xem phiếu và số tiền; phiếu mới chưa đồng nghĩa trung tâm đã nhận tiền.',
        'Thanh toán tại trung tâm theo hướng dẫn trên phiếu.',
        'Mở Kết quả học tập để xem các điểm và nhận xét hiện có.',
      ],
      note: 'VNPAY đang được hoãn; không nhập dữ liệu thẻ vào hệ thống này.',
    },
    ...commonGuides,
  ],
  PARENT: [
    {
      title: 'Theo dõi hồ sơ gia đình',
      summary: 'Xem dữ liệu của các học viên được liên kết với tài khoản phụ huynh.',
      pages: ['parent-overview', 'parent-enrollments', 'schedule-calendar'],
      steps: [
        'Mở Tổng quan gia đình để xem danh sách hồ sơ được liên kết.',
        'Nếu có nhiều con, chọn đúng hồ sơ trên bộ lọc của trang.',
        'Mở Lộ trình học của con hoặc Lịch học của con để xem lớp đã được xác nhận.',
      ],
      note: 'Nếu thiếu hồ sơ, liên hệ nhân viên để kiểm tra liên kết. Phụ huynh không tự tra cứu tài khoản học viên.',
    },
    {
      title: 'Chuyên cần, xin nghỉ, chuyển lớp và kết quả',
      summary: 'Theo dõi việc học của con và gửi yêu cầu nghỉ trong phạm vi được liên kết.',
      pages: ['parent-attendance', 'parent-leave-requests', 'parent-class-transfers', 'parent-grades'],
      steps: [
        'Chọn hồ sơ con rồi xem Chuyên cần của con hoặc Kết quả học tập của con.',
        'Nếu cần xin nghỉ, chọn đúng con và buổi học thực tế sắp diễn ra rồi gửi lý do.',
        'Mở lại trang xin nghỉ để theo dõi quyết định; quyền truy cập chỉ gồm hồ sơ được liên kết.',
        'Gửi yêu cầu chuyển lớp cho đúng hồ sơ con; trung tâm sẽ kiểm tra lịch, chỗ trống và tình trạng học phí.',
      ],
    },
    {
      title: 'Theo dõi học phí',
      summary: 'Xem phiếu học phí ngoại tuyến theo từng hồ sơ con.',
      pages: ['parent-payments'],
      steps: [
        'Chọn hồ sơ học viên cần xem.',
        'Kiểm tra lớp, số tiền và trạng thái phiếu.',
        'Thanh toán tại trung tâm; phiếu chỉ thành đã thanh toán khi nhân viên ghi nhận khoản thu.',
      ],
    },
    ...commonGuides,
  ],
}

export function getHelpGuidesForRole(role: string): HelpGuide[] {
  return guidesByRole[role] ?? []
}

export function getContextHelpGuide(role: string, page: PortalPage | null): HelpGuide | null {
  if (!page) return null
  return getHelpGuidesForRole(role).find((guide) => guide.pages.includes(page)) ?? null
}
