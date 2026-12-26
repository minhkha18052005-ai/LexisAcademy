import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const SEED_UPLOADS_DIR = join(dirname(fileURLToPath(import.meta.url)), '../var/private-uploads');

function toPdfAscii(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'))
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/[\\()]/g, (c) => `\\${c}`);
}

function buildAcademicPdfBuffer(title, subtitle, bodyLines) {
  const ops = [
    'BT',
    '/F1 16 Tf',
    '54 770 Td',
    `(${toPdfAscii('LEXIS ACADEMY - HE THONG QUAN LY DAO TAO NGOAI NGU')}) Tj`,
    '0 -26 Td',
    '/F1 13 Tf',
    `(${toPdfAscii(title)}) Tj`,
    '0 -20 Td',
    '/F1 10 Tf',
    `(${toPdfAscii(subtitle)}) Tj`,
    '0 -24 Td',
    '/F1 11 Tf',
  ];
  for (const line of bodyLines) {
    ops.push(`(${toPdfAscii(line)}) Tj`);
    ops.push('0 -18 Td');
  }
  ops.push('ET');
  const stream = ops.join('\n');
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

function writeSeedAcademicPdf(storageKey, title, subtitle, bodyLines) {
  mkdirSync(SEED_UPLOADS_DIR, { recursive: true });
  const buf = buildAcademicPdfBuffer(title, subtitle, bodyLines);
  writeFileSync(join(SEED_UPLOADS_DIR, storageKey), buf);
  return buf.length;
}

export class DemoSeedSafetyError extends Error {}

const EMPTY_DATABASE_MODELS = [
  'user',
  'parentStudent',
  'trainingProgram',
  'course',
  'room',
  'trainingClass',
  'enrollment',
  'classSession',
  'attendanceRecord',
  'payment',
  'admissionLead',
];

export const DEMO_USERS = [
  // ADMIN (2)
  { email: 'admin@lexis.edu.vn', fullName: 'Nguyễn Minh Quân', role: 'ADMIN', phone: '0903112201' },
  { email: 'giamdoc@lexis.edu.vn', fullName: 'Trần Thị Phương Thảo', role: 'ADMIN', phone: '0903112202' },
  // TRAINING_STAFF (4)
  { email: 'daotao@lexis.edu.vn', fullName: 'Lê Hoàng Bảo Ngọc', role: 'TRAINING_STAFF', phone: '0908223301' },
  { email: 'tuyensinh1@lexis.edu.vn', fullName: 'Phạm Quốc Khánh', role: 'TRAINING_STAFF', phone: '0908223302' },
  { email: 'tuyensinh2@lexis.edu.vn', fullName: 'Võ Thị Mỹ Linh', role: 'TRAINING_STAFF', phone: '0908223303' },
  { email: 'ketoan@lexis.edu.vn', fullName: 'Đặng Thu Hương', role: 'TRAINING_STAFF', phone: '0908223304' },
  // TEACHER (8)
  { email: 'gv.ielts1@lexis.edu.vn', fullName: 'Nguyễn Thị Lan Anh', role: 'TEACHER', phone: '0912334401' },
  { email: 'gv.ielts2@lexis.edu.vn', fullName: 'Trần Đức Minh', role: 'TEACHER', phone: '0912334402' },
  { email: 'gv.toeic1@lexis.edu.vn', fullName: 'Lê Thanh Tùng', role: 'TEACHER', phone: '0912334403' },
  { email: 'gv.toeic2@lexis.edu.vn', fullName: 'Phạm Ngọc Hân', role: 'TEACHER', phone: '0912334404' },
  { email: 'gv.giaotiep1@lexis.edu.vn', fullName: 'Huỳnh Gia Bảo', role: 'TEACHER', phone: '0912334405' },
  { email: 'gv.giaotiep2@lexis.edu.vn', fullName: 'Đỗ Thị Quỳnh Như', role: 'TEACHER', phone: '0912334406' },
  { email: 'gv.cambridge1@lexis.edu.vn', fullName: 'Bùi Thị Thanh Xuân', role: 'TEACHER', phone: '0912334407' },
  { email: 'gv.cambridge2@lexis.edu.vn', fullName: 'Ngô Văn Hải', role: 'TEACHER', phone: '0912334408' },
  // STUDENT (30): 12 Tiểu học/THCS (0..11), 10 Sinh viên (12..21), 8 Người đi làm (22..29)
  { email: 'minhkhang.hs@gmail.com', fullName: 'Nguyễn Minh Khang', role: 'STUDENT', phone: '0351001001' },
  { email: 'baochau.hs@gmail.com', fullName: 'Nguyễn Bảo Châu', role: 'STUDENT', phone: '0351001002' },
  { email: 'giahuy.hs@gmail.com', fullName: 'Trần Gia Huy', role: 'STUDENT', phone: '0351001003' },
  { email: 'nhuy.hs@gmail.com', fullName: 'Trần Như Ý', role: 'STUDENT', phone: '0351001004' },
  { email: 'anhthu.hs@gmail.com', fullName: 'Lê Anh Thư', role: 'STUDENT', phone: '0351001005' },
  { email: 'duyanh.hs@gmail.com', fullName: 'Phạm Duy Anh', role: 'STUDENT', phone: '0351001006' },
  { email: 'khanhvy.hs@gmail.com', fullName: 'Võ Khánh Vy', role: 'STUDENT', phone: '0351001007' },
  { email: 'quocbao.hs@gmail.com', fullName: 'Đặng Quốc Bảo', role: 'STUDENT', phone: '0351001008' },
  { email: 'thientam.hs@gmail.com', fullName: 'Huỳnh Thiện Tâm', role: 'STUDENT', phone: '0351001009' },
  { email: 'ngocha.hs@gmail.com', fullName: 'Đỗ Ngọc Hà', role: 'STUDENT', phone: '0351001010' },
  { email: 'hoangphuc.hs@gmail.com', fullName: 'Bùi Hoàng Phúc', role: 'STUDENT', phone: '0351001011' },
  { email: 'tuongvy.hs@gmail.com', fullName: 'Ngô Tường Vy', role: 'STUDENT', phone: '0351001012' },
  // 10 Sinh viên
  { email: 'hoangnam.sv@gmail.com', fullName: 'Nguyễn Hoàng Nam', role: 'STUDENT', phone: '0362002001' },
  { email: 'thanhhuyen.sv@gmail.com', fullName: 'Trần Thanh Huyền', role: 'STUDENT', phone: '0362002002' },
  { email: 'minhtri.sv@gmail.com', fullName: 'Lê Minh Trí', role: 'STUDENT', phone: '0362002003' },
  { email: 'kimngan.sv@gmail.com', fullName: 'Phạm Kim Ngân', role: 'STUDENT', phone: '0362002004' },
  { email: 'tuananh.sv@gmail.com', fullName: 'Võ Tuấn Anh', role: 'STUDENT', phone: '0362002005' },
  { email: 'phuonglinh.sv@gmail.com', fullName: 'Đặng Phương Linh', role: 'STUDENT', phone: '0362002006' },
  { email: 'quangvinh.sv@gmail.com', fullName: 'Huỳnh Quang Vinh', role: 'STUDENT', phone: '0362002007' },
  { email: 'thuytrang.sv@gmail.com', fullName: 'Đỗ Thùy Trang', role: 'STUDENT', phone: '0362002008' },
  { email: 'nhathao.sv@gmail.com', fullName: 'Bùi Nhật Hào', role: 'STUDENT', phone: '0362002009' },
  { email: 'dieulinh.sv@gmail.com', fullName: 'Ngô Diệu Linh', role: 'STUDENT', phone: '0362002010' },
  // 8 Người đi làm
  { email: 'trongnghia.work@gmail.com', fullName: 'Nguyễn Trọng Nghĩa', role: 'STUDENT', phone: '0703003001' },
  { email: 'maiphuong.work@gmail.com', fullName: 'Trần Mai Phương', role: 'STUDENT', phone: '0703003002' },
  { email: 'vanthanh.work@gmail.com', fullName: 'Lê Văn Thành', role: 'STUDENT', phone: '0703003003' },
  { email: 'hongnhung.work@gmail.com', fullName: 'Phạm Hồng Nhung', role: 'STUDENT', phone: '0703003004' },
  { email: 'hoanglong.work@gmail.com', fullName: 'Võ Hoàng Long', role: 'STUDENT', phone: '0703003005' },
  { email: 'bichngoc.work@gmail.com', fullName: 'Đặng Bích Ngọc', role: 'STUDENT', phone: '0703003006' },
  { email: 'thanhson.work@gmail.com', fullName: 'Huỳnh Thanh Sơn', role: 'STUDENT', phone: '0703003007' },
  { email: 'kieuoanh.work@gmail.com', fullName: 'Đỗ Kiều Oanh', role: 'STUDENT', phone: '0703003008' },
  // PARENT (12)
  { email: 'phuhuynh.hung@gmail.com', fullName: 'Nguyễn Văn Hùng', role: 'PARENT', phone: '0909445501' },
  { email: 'phuhuynh.hanh@gmail.com', fullName: 'Trần Thị Hạnh', role: 'PARENT', phone: '0909445502' },
  { email: 'phuhuynh.tuan@gmail.com', fullName: 'Lê Minh Tuấn', role: 'PARENT', phone: '0909445503' },
  { email: 'phuhuynh.hoa@gmail.com', fullName: 'Phạm Thị Hoa', role: 'PARENT', phone: '0909445504' },
  { email: 'phuhuynh.cuong@gmail.com', fullName: 'Võ Quốc Cường', role: 'PARENT', phone: '0909445505' },
  { email: 'phuhuynh.lan@gmail.com', fullName: 'Đặng Thị Ngọc Lan', role: 'PARENT', phone: '0909445506' },
  { email: 'phuhuynh.dung@gmail.com', fullName: 'Huỳnh Tấn Dũng', role: 'PARENT', phone: '0909445507' },
  { email: 'phuhuynh.mai@gmail.com', fullName: 'Đỗ Thị Tuyết Mai', role: 'PARENT', phone: '0909445508' },
  { email: 'phuhuynh.son@gmail.com', fullName: 'Bùi Thanh Sơn', role: 'PARENT', phone: '0909445509' },
  { email: 'phuhuynh.thu@gmail.com', fullName: 'Ngô Thị Minh Thư', role: 'PARENT', phone: '0909445510' },
  { email: 'phuhuynh.ha@gmail.com', fullName: 'Nguyễn Thị Thu Hà', role: 'PARENT', phone: '0909445511' },
  { email: 'phuhuynh.khoa@gmail.com', fullName: 'Trần Đăng Khoa', role: 'PARENT', phone: '0909445512' },
];

const ROOMS = [
  { code: 'P.101', name: 'Phòng P.101 – Cambridge Kids', capacity: 16 },
  { code: 'P.102', name: 'Phòng P.102 – Giao tiếp', capacity: 18 },
  { code: 'P.201', name: 'Phòng P.201 – IELTS Studio', capacity: 20 },
  { code: 'P.202', name: 'Phòng P.202 – TOEIC Lab', capacity: 24 },
  { code: 'P.301', name: 'Phòng P.301 – Học thuật', capacity: 20 },
  { code: 'P.302', name: 'Phòng P.302 – Hội thảo', capacity: 30 },
];

const PROGRAMS = [
  {
    code: 'CAMBRIDGE',
    name: 'Tiếng Anh Thiếu Nhi & Thiếu Niên (Cambridge)',
    description: 'Lộ trình chuẩn khung Cambridge dành cho học sinh Tiểu học và THCS từ Starters đến KET A2, rèn phát âm chuẩn và phản xạ tự nhiên.',
  },
  {
    code: 'COMM',
    name: 'Tiếng Anh Giao Tiếp Thực Chiến',
    description: 'Chương trình luyện phản xạ nghe – nói theo tình huống đời sống và công sở, giúp sinh viên và người đi làm tự tin sử dụng tiếng Anh.',
  },
  {
    code: 'IELTS',
    name: 'Luyện Thi IELTS Học Thuật',
    description: 'Đào tạo 4 kỹ năng học thuật chuyên sâu từ Pre-IELTS 4.5 đến IELTS Mastery 7.5+, có chấm chữa chi tiết Writing & Speaking hàng tuần.',
  },
  {
    code: 'TOEIC',
    name: 'Luyện Thi TOEIC 4 Kỹ Năng',
    description: 'Lộ trình chinh phục TOEIC 500+ đến 700+ phục vụ chuẩn đầu ra đại học và tuyển dụng doanh nghiệp với bộ đề sát thực tế.',
  },
];

const COURSES = [
  {
    programCode: 'CAMBRIDGE', code: 'CAM-STA', name: 'Cambridge Starters', level: 'Pre-A1', durationWeeks: 12, tuitionFee: 3600000,
    description: 'Mục tiêu: Làm quen bảng chữ cái, từ vựng chủ đề gần gũi và mẫu câu giao tiếp cơ bản đạt chuẩn Pre-A1 Starters. Giáo trình: Fun for Starters (Cambridge). Đối tượng: Học sinh 6–8 tuổi.',
  },
  {
    programCode: 'CAMBRIDGE', code: 'CAM-MOV', name: 'Cambridge Movers', level: 'A1', durationWeeks: 12, tuitionFee: 3800000,
    description: 'Mục tiêu: Đọc hiểu đoạn văn ngắn, đặt câu hỏi và kể chuyện đơn giản đạt chuẩn A1 Movers. Giáo trình: Fun for Movers (Cambridge). Đối tượng: Học sinh 8–10 tuổi.',
  },
  {
    programCode: 'CAMBRIDGE', code: 'CAM-FLY', name: 'Cambridge Flyers', level: 'A2', durationWeeks: 12, tuitionFee: 4200000,
    description: 'Mục tiêu: Hoàn thiện 4 kỹ năng mức A2 Flyers, viết đoạn văn ngắn và thuyết trình chủ đề học đường. Giáo trình: Fun for Flyers (Cambridge). Đối tượng: Học sinh 10–12 tuổi.',
  },
  {
    programCode: 'CAMBRIDGE', code: 'CAM-KET', name: 'Cambridge KET A2', level: 'A2', durationWeeks: 14, tuitionFee: 4800000,
    description: 'Mục tiêu: Đạt chứng chỉ Cambridge A2 Key for Schools, vững nền tảng ngữ pháp THCS. Giáo trình: Compact Key for Schools. Đối tượng: Học sinh THCS 11–14 tuổi.',
  },
  {
    programCode: 'COMM', code: 'COM-A1', name: 'Giao tiếp nền tảng A1', level: 'A1', durationWeeks: 10, tuitionFee: 3500000,
    description: 'Mục tiêu: Chuẩn hóa phát âm IPA, xây dựng 800 từ vựng thông dụng và hội thoại tình huống cơ bản. Giáo trình: English File Beginner. Đối tượng: Người mất gốc hoặc mới bắt đầu.',
  },
  {
    programCode: 'COMM', code: 'COM-A2', name: 'Giao tiếp sơ trung cấp A2', level: 'A2', durationWeeks: 10, tuitionFee: 3900000,
    description: 'Mục tiêu: Tăng tốc phản xạ nghe – nói trong du lịch, mua sắm, giới thiệu bản thân và công việc. Giáo trình: English File Elementary. Đối tượng: Học viên đã có nền tảng A1.',
  },
  {
    programCode: 'COMM', code: 'COM-B1', name: 'Giao tiếp phản xạ B1', level: 'B1', durationWeeks: 12, tuitionFee: 4500000,
    description: 'Mục tiêu: Trình bày quan điểm mạch lạc, xử lý tình huống bất ngờ và thảo luận nhóm tự nhiên. Giáo trình: Speakout Intermediate. Đối tượng: Sinh viên và người đi làm.',
  },
  {
    programCode: 'COMM', code: 'COM-B2', name: 'Giao tiếp công sở B2', level: 'B2', durationWeeks: 12, tuitionFee: 5200000,
    description: 'Mục tiêu: Thuyết trình, họp trực tuyến, viết email thương mại và đàm phán bằng tiếng Anh. Giáo trình: Business Partner B2. Đối tượng: Nhân sự doanh nghiệp, quản lý trẻ.',
  },
  {
    programCode: 'IELTS', code: 'IEL-PRE', name: 'Pre-IELTS 4.5', level: 'B1', durationWeeks: 10, tuitionFee: 5500000,
    description: 'Mục tiêu: Củng cố ngữ pháp học thuật, phát âm và làm quen định dạng 4 kỹ năng IELTS đầu ra 4.5–5.0. Giáo trình: Mindset for IELTS Foundation. Đối tượng: Học sinh THPT & sinh viên.',
  },
  {
    programCode: 'IELTS', code: 'IEL-FND', name: 'IELTS Foundation 5.5', level: 'B2', durationWeeks: 12, tuitionFee: 6800000,
    description: 'Mục tiêu: Nắm vững chiến thuật Reading/Listening, viết Task 1–2 đúng cấu trúc đạt 5.5+. Giáo trình: Mindset for IELTS Level 1. Đối tượng: Học viên đạt đầu vào 4.5.',
  },
  {
    programCode: 'IELTS', code: 'IEL-INT', name: 'IELTS Intensive 6.5+', level: 'B2+', durationWeeks: 12, tuitionFee: 8200000,
    description: 'Mục tiêu: Luyện đề chuyên sâu 4 kỹ năng, chấm chữa 1-1 Writing & Speaking cam kết đầu ra 6.5+. Giáo trình: Cambridge IELTS 16–19 & giáo trình nội bộ Lexis. Đối tượng: Học viên đạt 5.5.',
  },
  {
    programCode: 'IELTS', code: 'IEL-MAS', name: 'IELTS Mastery 7.5+', level: 'C1', durationWeeks: 12, tuitionFee: 9500000,
    description: 'Mục tiêu: Nâng cấp từ vựng học thuật C1, lập luận sắc bén và tối ưu chiến thuật đạt 7.5–8.0+. Giáo trình: Cambridge IELTS & Lexis Academic Pack. Đối tượng: Học viên đạt 6.5.',
  },
  {
    programCode: 'TOEIC', code: 'TOE-500', name: 'TOEIC 500+ Nền tảng', level: 'A2', durationWeeks: 10, tuitionFee: 3800000,
    description: 'Mục tiêu: Hệ thống ngữ pháp trọng tâm Part 5–6, luyện nghe Part 1–4 đạt tối thiểu 500–550 điểm. Giáo trình: Hacker TOEIC Start. Đối tượng: Sinh viên cần chuẩn đầu ra.',
  },
  {
    programCode: 'TOEIC', code: 'TOE-700', name: 'TOEIC 700+ Tăng tốc', level: 'B2', durationWeeks: 12, tuitionFee: 4900000,
    description: 'Mục tiêu: Chiến thuật giải đề tốc độ cao Part 3–4–7 và luyện Speaking/Writing công sở đạt 700+. Giáo trình: ETS TOEIC 2024–2026. Đối tượng: Sinh viên năm cuối & người đi làm.',
  },
];

const REAL_ENGLISH_QUESTIONS = [
  { prompt: 'Choose the best option: She _____ to Ho Chi Minh City three times this year.', options: ['has been', 'was', 'goes', 'is going'], correctOptionIndex: 0 },
  { prompt: 'Select the closest synonym to "substantial" in academic writing:', options: ['minor', 'significant', 'temporary', 'uncertain'], correctOptionIndex: 1 },
  { prompt: 'Complete the sentence: If the traffic _____ lighter, we would arrive before 8 AM.', options: ['is', 'was being', 'were', 'had been'], correctOptionIndex: 2 },
  { prompt: 'Which connector correctly introduces a contrasting idea?', options: ['Furthermore', 'Consequently', 'Nevertheless', 'Similarly'], correctOptionIndex: 2 },
  { prompt: 'Choose the correct collocation: The committee decided to _____ a thorough investigation.', options: ['make', 'conduct', 'do', 'create'], correctOptionIndex: 1 },
  { prompt: 'Fill in the blank: The quarterly report must be submitted _____ Friday at 5 PM.', options: ['by', 'until', 'during', 'since'], correctOptionIndex: 0 },
  { prompt: 'Identify the grammatically correct sentence:', options: ['Despite it rained, we went out.', 'Although the rain, we went out.', 'Despite the heavy rain, we went out.', 'In spite of it rained, we went out.'], correctOptionIndex: 2 },
  { prompt: 'Choose the right form: Not only _____ the project on time, but she also reduced costs.', options: ['she finished', 'did she finish', 'she did finish', 'finished she'], correctOptionIndex: 1 },
  { prompt: 'In TOEIC Part 5: All employees are required to attend the safety workshop _____ they have prior certification.', options: ['unless', 'because', 'despite', 'whether'], correctOptionIndex: 0 },
  { prompt: 'What does "mitigate" mean in environmental discussions?', options: ['to worsen rapidly', 'to measure accurately', 'to make less severe', 'to ignore completely'], correctOptionIndex: 2 },
  { prompt: 'Choose the correct preposition: Our team is responsible _____ coordinating the placement tests.', options: ['to', 'for', 'with', 'about'], correctOptionIndex: 1 },
  { prompt: 'Select the best option: By the time the semester ends, students _____ over 40 essays.', options: ['will write', 'wrote', 'will have written', 'are writing'], correctOptionIndex: 2 },
  { prompt: 'Which phrase is most polite in a business email?', options: ['Send me the file now.', 'Could you please share the updated schedule?', 'Give me the file ASAP.', 'You must reply today.'], correctOptionIndex: 1 },
  { prompt: 'Choose the correct passive form: The new curriculum _____ by the academic board last month.', options: ['approved', 'was approved', 'is approving', 'has approving'], correctOptionIndex: 1 },
  { prompt: 'Complete the sentence: Neither the manager nor the assistants _____ available this afternoon.', options: ['is', 'was', 'are', 'be'], correctOptionIndex: 2 },
  { prompt: 'Select the best word: Regular speaking practice _____ learners build natural fluency.', options: ['helps', 'prevents', 'avoids', 'denies'], correctOptionIndex: 0 },
  { prompt: 'Choose the correct relative pronoun: The textbook _____ we use in class includes audio tracks.', options: ['who', 'whom', 'which', 'whose'], correctOptionIndex: 2 },
  { prompt: 'Which sentence expresses a polite suggestion?', options: ['Why do not we review Unit 4 together?', 'We should not review Unit 4.', 'How about reviewing Unit 4 together?', 'You have to review Unit 4.'], correctOptionIndex: 2 },
];

function dateOnlyUtc(date) {
  const normalized = new Date(date);
  normalized.setUTCHours(0, 0, 0, 0);
  return normalized;
}

function addDays(date, amount) {
  const result = dateOnlyUtc(date);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

function combineUtc(date, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = dateOnlyUtc(date);
  d.setUTCHours(h - 7, m, 0, 0); // Asia/Ho_Chi_Minh (UTC+7)
  return d;
}

export async function resetDatabase(prisma) {
  const tables = [
    'learning_quiz_attempt_answers',
    'learning_quiz_attempts',
    'learning_quiz_questions',
    'learning_quizzes',
    'learning_questions',
    'assignment_submissions',
    'learning_assignments',
    'learning_materials',
    'learning_certificates',
    'course_reviews',
    'admission_lead_activities',
    'admission_leads',
    'class_transfer_history',
    'class_transfer_requests',
    'makeup_request_history',
    'makeup_attendance',
    'makeup_requests',
    'leave_requests',
    'support_ticket_messages',
    'support_tickets',
    'notification_preferences',
    'notifications',
    'audit_logs',
    'session_change_requests',
    'class_session_changes',
    '"AttendanceRecord"',
    '"ClassSession"',
    '"TuitionAdjustment"',
    '"Payment"',
    'assessment_results',
    'class_assessments',
    'enrollment_grades',
    '"Enrollment"',
    '"TrainingClass"',
    '"Course"',
    'training_programs',
    'rooms',
    'parent_students',
    'users',
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE;`);
}

export async function seedDemoData(prisma, password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new DemoSeedSafetyError('DEMO_SEED_PASSWORD must contain at least 12 characters.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  return prisma.$transaction(
    async (tx) => {
      const counts = await Promise.all(
        EMPTY_DATABASE_MODELS.map((model) => tx[model].count()),
      );
      const occupied = EMPTY_DATABASE_MODELS.filter((_m, idx) => counts[idx] > 0);
      if (occupied.length > 0) {
        throw new DemoSeedSafetyError(
          `Demo seed stopped because this database already contains data (${occupied.join(', ')}). No records were changed.`,
        );
      }

      // 1. Users (56)
      const createdUsers = [];
      const userByEmail = new Map();
      for (const u of DEMO_USERS) {
        const record = await tx.user.create({
          data: {
            fullName: u.fullName,
            email: u.email.toLowerCase(),
            passwordHash,
            phone: u.phone,
            role: u.role,
            isActive: true,
          },
          select: { id: true, email: true, role: true, fullName: true },
        });
        createdUsers.push(record);
        userByEmail.set(record.email, record);
      }

      const admins = createdUsers.filter((u) => u.role === 'ADMIN');
      const staffs = createdUsers.filter((u) => u.role === 'TRAINING_STAFF');
      const teachers = createdUsers.filter((u) => u.role === 'TEACHER');
      const students = createdUsers.filter((u) => u.role === 'STUDENT');
      const parents = createdUsers.filter((u) => u.role === 'PARENT');

      // 2. Parent-Student links (12 kids linked to 12 parents; parent[0] has 2 kids, parent[1] has 2 kids)
      const parentStudentPairs = [
        [0, 0], [0, 1], // Nguyễn Văn Hùng -> Minh Khang, Bảo Châu (2 con)
        [1, 2], [1, 3], // Trần Thị Hạnh -> Gia Huy, Như Ý (2 con)
        [2, 4], [3, 5], [4, 6], [5, 7],
        [6, 8], [7, 9], [8, 10], [9, 11],
        [10, 0], [11, 2], // Mẹ/Bố thứ hai cùng theo dõi
      ];
      for (const [pIdx, sIdx] of parentStudentPairs) {
        await tx.parentStudent.create({
          data: { parentId: parents[pIdx].id, studentId: students[sIdx].id },
        });
      }

      // 3. Rooms (6)
      const roomByCode = new Map();
      for (const r of ROOMS) {
        const room = await tx.room.create({ data: r });
        roomByCode.set(room.code, room);
      }

      // 4. Programs (4) & Courses (14)
      const programByCode = new Map();
      for (const p of PROGRAMS) {
        const program = await tx.trainingProgram.create({ data: p });
        programByCode.set(program.code, program);
      }

      const courseByCode = new Map();
      for (const c of COURSES) {
        const course = await tx.course.create({
          data: {
            code: c.code,
            name: c.name,
            description: c.description,
            level: c.level,
            tuitionFee: c.tuitionFee,
            durationWeeks: c.durationWeeks,
            isActive: true,
            programId: programByCode.get(c.programCode).id,
          },
        });
        courseByCode.set(course.code, course);
      }

      // 5. Training Classes (12): 6 IN_PROGRESS, 4 OPEN (1 full w/ waitlist), 2 COMPLETED
      const today = dateOnlyUtc(new Date());
      const classDefs = [
        // 6 IN_PROGRESS (no room/teacher conflict across slots)
        { code: 'CAM-STA-2601', name: 'Cambridge Starters – Sáng T7', course: 'CAM-STA', teacher: 6, room: 'P.101', weekday: 6, startTime: '08:30', endTime: '10:00', startOffset: -28, endOffset: 56, capacity: 16, status: 'IN_PROGRESS' },
        { code: 'CAM-MOV-2601', name: 'Cambridge Movers – Chiều T7', course: 'CAM-MOV', teacher: 7, room: 'P.101', weekday: 6, startTime: '14:30', endTime: '16:00', startOffset: -28, endOffset: 56, capacity: 16, status: 'IN_PROGRESS' },
        { code: 'COM-B1-2601', name: 'Giao tiếp phản xạ B1 – Tối T2', course: 'COM-B1', teacher: 4, room: 'P.102', weekday: 1, startTime: '18:30', endTime: '20:30', startOffset: -28, endOffset: 56, capacity: 18, status: 'IN_PROGRESS' },
        { code: 'IEL-FND-2601', name: 'IELTS Foundation 5.5 – Tối T3', course: 'IEL-FND', teacher: 0, room: 'P.201', weekday: 2, startTime: '18:30', endTime: '20:30', startOffset: -28, endOffset: 56, capacity: 20, status: 'IN_PROGRESS' },
        { code: 'IEL-INT-2601', name: 'IELTS Intensive 6.5+ – Tối T4', course: 'IEL-INT', teacher: 1, room: 'P.301', weekday: 3, startTime: '18:30', endTime: '20:30', startOffset: -28, endOffset: 56, capacity: 18, status: 'IN_PROGRESS' },
        { code: 'TOE-700-2601', name: 'TOEIC 700+ Tăng tốc – Tối T5', course: 'TOE-700', teacher: 2, room: 'P.202', weekday: 4, startTime: '18:30', endTime: '20:30', startOffset: -28, endOffset: 56, capacity: 22, status: 'IN_PROGRESS' },
        // 4 OPEN (CAM-FLY-2602 is full at capacity 4 with 2 waitlisted)
        { code: 'CAM-FLY-2602', name: 'Cambridge Flyers – Khai giảng T6', course: 'CAM-FLY', teacher: 6, room: 'P.101', weekday: 5, startTime: '17:30', endTime: '19:00', startOffset: 10, endOffset: 94, capacity: 4, status: 'OPEN' },
        { code: 'COM-B2-2602', name: 'Giao tiếp công sở B2 – Tối T6', course: 'COM-B2', teacher: 5, room: 'P.102', weekday: 5, startTime: '19:00', endTime: '21:00', startOffset: 14, endOffset: 98, capacity: 16, status: 'OPEN' },
        { code: 'IEL-MAS-2602', name: 'IELTS Mastery 7.5+ – Sáng CN', course: 'IEL-MAS', teacher: 0, room: 'P.301', weekday: 7, startTime: '08:30', endTime: '11:00', startOffset: 12, endOffset: 96, capacity: 16, status: 'OPEN' },
        { code: 'TOE-500-2602', name: 'TOEIC 500+ Nền tảng – Chiều CN', course: 'TOE-500', teacher: 3, room: 'P.202', weekday: 7, startTime: '14:00', endTime: '16:00', startOffset: 16, endOffset: 86, capacity: 20, status: 'OPEN' },
        // 2 COMPLETED (finished last month)
        { code: 'IEL-PRE-2510', name: 'Pre-IELTS 4.5 – Khóa K10', course: 'IEL-PRE', teacher: 1, room: 'P.201', weekday: 1, startTime: '18:30', endTime: '20:30', startOffset: -90, endOffset: -15, capacity: 18, status: 'COMPLETED' },
        { code: 'COM-A2-2510', name: 'Giao tiếp A2 – Khóa K10', course: 'COM-A2', teacher: 5, room: 'P.102', weekday: 3, startTime: '18:30', endTime: '20:30', startOffset: -90, endOffset: -18, capacity: 18, status: 'COMPLETED' },
      ];

      const classByCode = new Map();
      for (const cd of classDefs) {
        const room = roomByCode.get(cd.room);
        const course = courseByCode.get(cd.course);
        const cls = await tx.trainingClass.create({
          data: {
            code: cd.code,
            name: cd.name,
            courseId: course.id,
            teacherId: teachers[cd.teacher].id,
            roomId: room.id,
            roomName: room.name,
            weekday: cd.weekday,
            startTime: cd.startTime,
            endTime: cd.endTime,
            startDate: addDays(today, cd.startOffset),
            endDate: addDays(today, cd.endOffset),
            capacity: cd.capacity,
            status: cd.status,
          },
        });
        classByCode.set(cls.code, { ...cls, def: cd, course });
      }

      // 6. Class Sessions + Session Changes + Teacher Requests
      const sessionsByClass = new Map();
      for (const [code, cls] of classByCode.entries()) {
        const list = [];
        if (cls.status === 'IN_PROGRESS') {
          const offsets = [-21, -14, -7, -2, 5, 12];
          const topics = [
            'Unit 1 – Định hướng & Đánh giá nền tảng',
            'Unit 2 – Kỹ năng Nghe & Từ vựng trọng tâm',
            'Unit 3 – Cấu trúc câu & Thực hành Nói',
            'Unit 4 – Luyện tập chuyên sâu & Phản hồi',
            'Unit 5 – Thực hành tình huống & Mini Test',
            'Unit 6 – Tổng ôn giữa khóa',
          ];
          for (let i = 0; i < offsets.length; i++) {
            const sDate = addDays(today, offsets[i]);
            const session = await tx.classSession.create({
              data: {
                trainingClassId: cls.id,
                sessionDate: sDate,
                recurrenceDate: sDate,
                startsAt: combineUtc(sDate, cls.startTime),
                endsAt: combineUtc(sDate, cls.endTime),
                topic: topics[i],
                status: i < 4 ? 'COMPLETED' : 'SCHEDULED',
                sessionType: 'REGULAR',
                createdById: staffs[0].id,
                teacherId: cls.teacherId,
                roomId: cls.roomId,
              },
            });
            list.push(session);
          }
        } else if (cls.status === 'COMPLETED') {
          const offsets = [-60, -46, -32, -20];
          for (let i = 0; i < offsets.length; i++) {
            const sDate = addDays(today, offsets[i]);
            const session = await tx.classSession.create({
              data: {
                trainingClassId: cls.id,
                sessionDate: sDate,
                recurrenceDate: sDate,
                startsAt: combineUtc(sDate, cls.startTime),
                endsAt: combineUtc(sDate, cls.endTime),
                topic: `Chuyên đề ${i + 1} – Hoàn thiện kỹ năng`,
                status: 'COMPLETED',
                sessionType: 'REGULAR',
                createdById: staffs[0].id,
                teacherId: cls.teacherId,
                roomId: cls.roomId,
              },
            });
            list.push(session);
          }
        } else {
          // OPEN classes: 2 upcoming sessions
          const offsets = [cls.def.startOffset, cls.def.startOffset + 7];
          for (let i = 0; i < offsets.length; i++) {
            const sDate = addDays(today, offsets[i]);
            const session = await tx.classSession.create({
              data: {
                trainingClassId: cls.id,
                sessionDate: sDate,
                recurrenceDate: sDate,
                startsAt: combineUtc(sDate, cls.startTime),
                endsAt: combineUtc(sDate, cls.endTime),
                topic: i === 0 ? 'Buổi 1 – Khai giảng & Hướng dẫn lộ trình' : 'Buổi 2 – Thực hành kỹ năng nền tảng',
                status: 'SCHEDULED',
                sessionType: 'REGULAR',
                createdById: staffs[0].id,
                teacherId: cls.teacherId,
                roomId: cls.roomId,
              },
            });
            list.push(session);
          }
        }
        sessionsByClass.set(code, list);
      }

      // 3 ClassSessionChange (room change, teacher sub, postpone/reschedule)
      const ielFndSessions = sessionsByClass.get('IEL-FND-2601');
      const comB1Sessions = sessionsByClass.get('COM-B1-2601');
      const toe700Sessions = sessionsByClass.get('TOE-700-2601');
      await tx.classSessionChange.create({
        data: {
          sessionId: ielFndSessions[4].id,
          actorId: staffs[0].id,
          action: 'UPDATED',
          reason: 'Chuyển sang phòng P.302 rộng hơn để tổ chức thi thử Speaking.',
          beforeState: { room: 'P.201' },
          afterState: { room: 'P.302' },
        },
      });
      await tx.classSessionChange.create({
        data: {
          sessionId: comB1Sessions[4].id,
          actorId: staffs[0].id,
          action: 'ADMIN_ADJUSTMENT',
          reason: 'Phân công giáo viên Đỗ Thị Quỳnh Như dạy thay buổi 5.',
          beforeState: { teacher: teachers[4].fullName },
          afterState: { teacher: teachers[5].fullName },
        },
      });
      await tx.classSessionChange.create({
        data: {
          sessionId: toe700Sessions[5].id,
          actorId: staffs[0].id,
          action: 'RESCHEDULED',
          reason: 'Dời lịch buổi 6 sang sáng Chủ Nhật do bảo trì thiết bị âm thanh phòng Lab.',
          beforeState: { startTime: '18:30', endTime: '20:30' },
          afterState: { startTime: '09:00', endTime: '11:00' },
        },
      });

      // 2 SessionChangeRequest (1 PENDING, 1 APPROVED)
      await tx.sessionChangeRequest.create({
        data: {
          sessionId: ielFndSessions[5].id,
          requesterId: teachers[0].id,
          type: 'RESCHEDULE',
          status: 'PENDING',
          proposedDate: addDays(today, 14),
          proposedStartTime: '19:00',
          proposedEndTime: '21:00',
          reason: 'Giáo viên tham dự hội thảo khảo thí IELTS chiều thứ Ba, đề xuất dời sang tối thứ Năm.',
        },
      });
      await tx.sessionChangeRequest.create({
        data: {
          sessionId: comB1Sessions[4].id,
          requesterId: teachers[4].id,
          type: 'TEACHER_ABSENCE',
          status: 'APPROVED',
          reason: 'Báo bận công tác đột xuất, đã bàn giao giáo án cho cô Quỳnh Như dạy thay.',
          decisionNote: 'Đã điều phối giáo viên dạy thay và thông báo đến học viên.',
          decidedById: staffs[0].id,
          decidedAt: addDays(today, -1),
        },
      });

      // 7. Enrollments (~52 records across all statuses)
      const enrollmentSpecs = [
        // CAM-STA-2601 (IN_PROGRESS) - 6 kids
        ...[0, 1, 2, 3, 4, 5].map((s) => ({ cls: 'CAM-STA-2601', s, status: 'CONFIRMED' })),
        // CAM-MOV-2601 (IN_PROGRESS) - 6 kids
        ...[6, 7, 8, 9, 10, 11].map((s) => ({ cls: 'CAM-MOV-2601', s, status: 'CONFIRMED' })),
        // COM-B1-2601 (IN_PROGRESS) - 6 adults/students
        ...[12, 13, 22, 23, 24, 25].map((s) => ({ cls: 'COM-B1-2601', s, status: 'CONFIRMED' })),
        // IEL-FND-2601 (IN_PROGRESS) - 6 students
        ...[14, 15, 16, 17, 18, 26].map((s) => ({ cls: 'IEL-FND-2601', s, status: 'CONFIRMED' })),
        // IEL-INT-2601 (IN_PROGRESS) - 5 students
        ...[19, 20, 21, 27, 28].map((s) => ({ cls: 'IEL-INT-2601', s, status: 'CONFIRMED' })),
        // TOE-700-2601 (IN_PROGRESS) - 5 students
        ...[12, 14, 16, 22, 29].map((s) => ({ cls: 'TOE-700-2601', s, status: 'CONFIRMED' })),
        // CAM-FLY-2602 (OPEN, capacity 4: 4 CONFIRMED + 2 WAITLISTED)
        ...[0, 2, 4, 6].map((s) => ({ cls: 'CAM-FLY-2602', s, status: 'CONFIRMED' })),
        ...[8, 10].map((s) => ({ cls: 'CAM-FLY-2602', s, status: 'WAITLISTED' })),
        // COM-B2-2602 (OPEN) - 2 CONFIRMED + 2 PENDING
        { cls: 'COM-B2-2602', s: 23, status: 'CONFIRMED' },
        { cls: 'COM-B2-2602', s: 25, status: 'CONFIRMED' },
        { cls: 'COM-B2-2602', s: 27, status: 'PENDING' },
        { cls: 'COM-B2-2602', s: 29, status: 'PENDING' },
        // IEL-MAS-2602 (OPEN) - 2 PENDING
        { cls: 'IEL-MAS-2602', s: 19, status: 'PENDING' },
        { cls: 'IEL-MAS-2602', s: 20, status: 'PENDING' },
        // TOE-500-2602 (OPEN) - 1 PENDING + 1 TRANSFERRED source
        { cls: 'TOE-500-2602', s: 13, status: 'PENDING' },
        { cls: 'TOE-500-2602', s: 15, status: 'TRANSFERRED' },
        // COMPLETED classes (IEL-PRE-2510 & COM-A2-2510) -> 8 COMPLETED enrollments
        ...[14, 15, 16, 17].map((s) => ({ cls: 'IEL-PRE-2510', s, status: 'COMPLETED' })),
        ...[22, 23, 24, 25].map((s) => ({ cls: 'COM-A2-2510', s, status: 'COMPLETED' })),
      ];

      const enrollments = [];
      const enrollmentsByClass = new Map();
      for (const spec of enrollmentSpecs) {
        const cls = classByCode.get(spec.cls);
        const enr = await tx.enrollment.create({
          data: {
            studentId: students[spec.s].id,
            trainingClassId: cls.id,
            status: spec.status,
            enrolledAt: addDays(today, cls.status === 'COMPLETED' ? -92 : -30),
            tuitionAtEnrollment: cls.course.tuitionFee,
          },
        });
        const full = { ...enr, classCode: spec.cls, studentIdx: spec.s, courseFee: Number(cls.course.tuitionFee) };
        enrollments.push(full);
        if (!enrollmentsByClass.has(spec.cls)) enrollmentsByClass.set(spec.cls, []);
        enrollmentsByClass.get(spec.cls).push(full);
      }

      // 8. Attendance Records (with 3 deliberate warning-threshold absent students!)
      const attendanceRecords = [];
      const absentStudentsWarn = new Set([students[2].id, students[15].id, students[24].id]);
      for (const [code, cls] of classByCode.entries()) {
        if (cls.status !== 'IN_PROGRESS' && cls.status !== 'COMPLETED') continue;
        const sessions = sessionsByClass.get(code).filter((s) => s.status === 'COMPLETED');
        const clsEnrollments = (enrollmentsByClass.get(code) ?? []).filter((e) => e.status === 'CONFIRMED' || e.status === 'COMPLETED');
        for (let si = 0; si < sessions.length; si++) {
          for (let ei = 0; ei < clsEnrollments.length; ei++) {
            const enr = clsEnrollments[ei];
            let status = 'PRESENT';
            if (absentStudentsWarn.has(enr.studentId) && si < 3) {
              status = 'ABSENT';
            } else if (si === 2 && ei === 1) {
              status = 'EXCUSED';
            } else if (si === 3 && ei === 2) {
              status = 'LATE';
            }
            const rec = await tx.attendanceRecord.create({
              data: { sessionId: sessions[si].id, enrollmentId: enr.id, status },
            });
            attendanceRecords.push({ ...rec, classCode: code, enrollment: enr, session: sessions[si] });
          }
        }
      }

      // 9. Leave Requests (4)
      const camStaEnrs = enrollmentsByClass.get('CAM-STA-2601');
      const ielFndEnrs = enrollmentsByClass.get('IEL-FND-2601');
      const comB1Enrs = enrollmentsByClass.get('COM-B1-2601');
      const camStaSessions = sessionsByClass.get('CAM-STA-2601');
      await tx.leaveRequest.create({
        data: {
          sessionId: camStaSessions[4].id,
          enrollmentId: camStaEnrs[0].id,
          requesterId: parents[0].id,
          reason: 'Gia đình có việc bận cuối tuần, xin phép cho bé nghỉ buổi 5.',
          status: 'PENDING',
        },
      });
      await tx.leaveRequest.create({
        data: {
          sessionId: ielFndSessions[4].id,
          enrollmentId: ielFndEnrs[0].id,
          requesterId: students[ielFndEnrs[0].studentIdx].id,
          reason: 'Trùng lịch thi giữa kỳ tại trường đại học.',
          status: 'APPROVED',
          decisionNote: 'Đã duyệt nghỉ có phép, học viên có thể đăng ký học bù tuần sau.',
          decidedById: staffs[0].id,
          decidedAt: addDays(today, -1),
        },
      });
      await tx.leaveRequest.create({
        data: {
          sessionId: comB1Sessions[5].id,
          enrollmentId: comB1Enrs[2].id,
          requesterId: students[comB1Enrs[2].studentIdx].id,
          reason: 'Đi công tác tỉnh đột xuất 2 ngày.',
          status: 'PENDING',
        },
      });
      await tx.leaveRequest.create({
        data: {
          sessionId: ielFndSessions[5].id,
          enrollmentId: ielFndEnrs[2].id,
          requesterId: students[ielFndEnrs[2].studentIdx].id,
          reason: 'Xin nghỉ không lý do cụ thể.',
          status: 'REJECTED',
          decisionNote: 'Vui lòng bổ sung lý do chính đáng trước 24 giờ.',
          decidedById: staffs[0].id,
          decidedAt: addDays(today, -1),
        },
      });

      // 10. Makeup Requests (4) + MakeupAttendance + MakeupRequestHistory
      const absentRecs = attendanceRecords.filter((r) => r.status === 'ABSENT');
      const ielIntSessions = sessionsByClass.get('IEL-INT-2601');
      const camMovSessions = sessionsByClass.get('CAM-MOV-2601');
      const makeupTargets = [
        { rec: absentRecs[0], target: camMovSessions[4], status: 'PENDING', reqId: parents[1].id, reason: 'Đăng ký học bù buổi vắng tuần trước.' },
        { rec: absentRecs[1], target: camMovSessions[5], status: 'APPROVED', reqId: parents[1].id, reason: 'Xin học bù cùng lớp Movers chiều Thứ 7.' },
        { rec: absentRecs[3], target: ielIntSessions[4], status: 'COMPLETED', reqId: students[15].id, reason: 'Học bù chuyên đề Reading & Writing.' },
        { rec: absentRecs[6], target: toe700Sessions[4], status: 'REJECTED', reqId: students[24].id, reason: 'Xin học bù khác khung chương trình.' },
      ];
      for (const mk of makeupTargets) {
        if (!mk.rec || !mk.target) continue;
        const req = await tx.makeupRequest.create({
          data: {
            sourceSessionId: mk.rec.sessionId,
            sourceAttendanceRecordId: mk.rec.id,
            enrollmentId: mk.rec.enrollmentId,
            targetSessionId: mk.target.id,
            requesterId: mk.reqId,
            status: mk.status,
            reason: mk.reason,
            decisionNote: mk.status === 'PENDING' ? null : mk.status === 'REJECTED' ? 'Lớp đích không tương đương lộ trình.' : 'Đã xác nhận còn chỗ học bù.',
            decidedById: mk.status === 'PENDING' ? null : staffs[0].id,
            decidedAt: mk.status === 'PENDING' ? null : addDays(today, -1),
          },
        });
        await tx.makeupRequestHistory.create({
          data: { requestId: req.id, actorId: mk.reqId, action: 'CREATED', note: mk.reason },
        });
        if (mk.status !== 'PENDING') {
          await tx.makeupRequestHistory.create({
            data: { requestId: req.id, actorId: staffs[0].id, action: mk.status === 'COMPLETED' ? 'COMPLETED' : mk.status, note: 'Đã cập nhật trạng thái xử lý học vụ.' },
          });
        }
        if (mk.status === 'COMPLETED') {
          await tx.makeupAttendance.create({
            data: {
              requestId: req.id,
              sourceAttendanceRecordId: mk.rec.id,
              enrollmentId: mk.rec.enrollmentId,
              targetSessionId: mk.target.id,
              status: 'PRESENT',
              recordedById: teachers[1].id,
            },
          });
        }
      }

      // 11. Class Transfer Requests (3) + History
      const transferredSource = enrollments.find((e) => e.status === 'TRANSFERRED');
      const resultingEnr = enrollments.find((e) => e.classCode === 'IEL-FND-2601' && e.studentIdx === 15);
      const transferApproved = await tx.classTransferRequest.create({
        data: {
          sourceEnrollmentId: transferredSource.id,
          targetClassId: classByCode.get('IEL-FND-2601').id,
          requesterId: students[15].id,
          status: 'APPROVED',
          reason: 'Chuyển từ TOEIC sang IELTS Foundation theo định hướng du học.',
          decisionNote: 'Đã rà soát chênh lệch học phí và bảo toàn lịch sử lớp cũ.',
          equivalenceReviewed: true,
          tuitionReviewNote: 'Đã bù phần chênh lệch học phí theo quy định.',
          decidedById: staffs[0].id,
          decidedAt: addDays(today, -10),
          resultingEnrollmentId: resultingEnr.id,
        },
      });
      await tx.classTransferHistory.create({
        data: { requestId: transferApproved.id, actorId: staffs[0].id, action: 'APPROVED', note: 'Hoàn tất chuyển lớp.' },
      });
      const transferPending = await tx.classTransferRequest.create({
        data: {
          sourceEnrollmentId: comB1Enrs[0].id,
          targetClassId: classByCode.get('COM-B2-2602').id,
          requesterId: students[comB1Enrs[0].studentIdx].id,
          status: 'PENDING',
          reason: 'Muốn chuyển sang lớp Giao tiếp công sở B2 tối Thứ 6 cho phù hợp lịch làm việc.',
        },
      });
      await tx.classTransferHistory.create({
        data: { requestId: transferPending.id, actorId: students[comB1Enrs[0].studentIdx].id, action: 'CREATED', note: 'Gửi yêu cầu chuyển lớp.' },
      });
      const transferRejected = await tx.classTransferRequest.create({
        data: {
          sourceEnrollmentId: camStaEnrs[1].id,
          targetClassId: classByCode.get('CAM-FLY-2602').id,
          requesterId: parents[0].id,
          status: 'REJECTED',
          reason: 'Đề nghị chuyển sang lớp Flyers.',
          decisionNote: 'Lớp Flyers đã đủ sĩ số tối đa và vượt trình độ hiện tại của bé.',
          decidedById: staffs[0].id,
          decidedAt: addDays(today, -3),
        },
      });
      await tx.classTransferHistory.create({
        data: { requestId: transferRejected.id, actorId: staffs[0].id, action: 'REJECTED', note: 'Từ chối do không đủ điều kiện sức chứa.' },
      });

      // 12. LMS: Materials, Assignments + Submissions, Questions (18), Quizzes (3) + Attempts, Assessments + Grades + Certificates
      const inProgressCodes = ['CAM-STA-2601', 'CAM-MOV-2601', 'COM-B1-2601', 'IEL-FND-2601', 'IEL-INT-2601', 'TOE-700-2601'];
      for (const code of inProgressCodes) {
        const cls = classByCode.get(code);
        const clsEnrs = enrollmentsByClass.get(code) ?? [];
        // 3 materials per IN_PROGRESS class
        const matTitles = [
          `Đề cương chi tiết & Lộ trình ${cls.course.name}`,
          'Bộ từ vựng trọng tâm & Audio luyện nghe Unit 1–3',
          'Tài liệu thực hành kỹ năng nói & mẫu câu chuẩn',
        ];
        for (let m = 0; m < matTitles.length; m++) {
          const storageKey = `seed-${code.toLowerCase()}-mat-${m + 1}.pdf`;
          const fileSize = writeSeedAcademicPdf(
            storageKey,
            matTitles[m],
            `Lop: ${code} - ${cls.name} | Khoa hoc: ${cls.course.name}`,
            [
              '1. Muc tieu hoc tap: Nam vung kien thuc trong tam va thuc hanh 4 ky nang.',
              '2. Noi dung chi tiet: He thong tu vung, ngu phap ung dung va bai tap mau.',
              '3. Huong dan tu hoc: Hoan thanh bai tap tuan va nop tren cong LMS Lexis Academy.',
              '4. Tai lieu bien soan noi bo boi Bo phan Chuyen mon Lexis Academy (2026).',
            ],
          );
          await tx.learningMaterial.create({
            data: {
              trainingClassId: cls.id,
              title: matTitles[m],
              description: 'Tài liệu học tập chính thức biên soạn bởi bộ phận chuyên môn Lexis Academy.',
              storageKey,
              originalFilename: `${code}-tai-lieu-${m + 1}.pdf`,
              mimeType: 'application/pdf',
              fileSize,
              isPublished: true,
              createdById: cls.teacherId,
            },
          });
        }
        // 2 assignments per IN_PROGRESS class
        for (let a = 0; a < 2; a++) {
          const assessment = await tx.classAssessment.create({
            data: {
              trainingClassId: cls.id,
              title: a === 0 ? 'Bài tập tuần 2 – Thực hành ngữ pháp & viết' : 'Bài tập tuần 4 – Dự án kỹ năng tổng hợp',
              description: 'Nộp bài trực tuyến trên cổng học tập Lexis Academy.',
              maxScore: 10,
              weight: 1,
              resultsPublished: a === 0,
              createdById: cls.teacherId,
            },
          });
          const assignment = await tx.learningAssignment.create({
            data: {
              trainingClassId: cls.id,
              assessmentId: assessment.id,
              title: assessment.title,
              description: 'Hoàn thành đầy đủ các yêu cầu trong phiếu bài tập và nộp đúng hạn.',
              dueAt: addDays(today, a === 0 ? -5 : 7),
              isPublished: true,
              publishedAt: addDays(today, -14),
              createdById: cls.teacherId,
            },
          });
          // Submissions & grades for first 3 students
          for (let ei = 0; ei < Math.min(3, clsEnrs.length); ei++) {
            await tx.assignmentSubmission.create({
              data: {
                assignmentId: assignment.id,
                enrollmentId: clsEnrs[ei].id,
                attemptNumber: 1,
                content: `Bài làm hoàn chỉnh của học viên cho ${assignment.title}.`,
                submittedAt: addDays(today, a === 0 ? (ei === 2 ? -3 : -6) : -1), // ei=2 late on a=0
              },
            });
            if (a === 0) {
              await tx.assessmentResult.create({
                data: {
                  assessmentId: assessment.id,
                  enrollmentId: clsEnrs[ei].id,
                  score: 7.5 + ei * 0.75,
                  feedback: 'Trình bày rõ ràng, cần chú ý thêm chia thì ở phần viết đoạn.',
                  recordedById: cls.teacherId,
                },
              });
            }
          }
        }
      }

      // 18 real English questions distributed across IELTS/TOEIC/COMM classes + 3 Quizzes
      const quizClassCodes = ['IEL-FND-2601', 'TOE-700-2601', 'COM-B1-2601'];
      for (let qi = 0; qi < quizClassCodes.length; qi++) {
        const cls = classByCode.get(quizClassCodes[qi]);
        const clsEnrs = enrollmentsByClass.get(quizClassCodes[qi]) ?? [];
        const qs = [];
        for (let k = 0; k < 6; k++) {
          const srcQ = REAL_ENGLISH_QUESTIONS[qi * 6 + k];
          const q = await tx.learningQuestion.create({
            data: {
              trainingClassId: cls.id,
              prompt: srcQ.prompt,
              options: srcQ.options,
              correctOptionIndex: srcQ.correctOptionIndex,
              createdById: cls.teacherId,
            },
          });
          qs.push(q);
        }
        const quizAssessment = await tx.classAssessment.create({
          data: {
            trainingClassId: cls.id,
            title: `Bài kiểm tra trắc nghiệm giữa khóa – ${cls.course.code}`,
            description: 'Đánh giá nhanh ngữ pháp và từ vựng trọng tâm.',
            maxScore: 6,
            weight: 1.5,
            resultsPublished: qi !== 2, // Quiz 3 unpublished results
            createdById: cls.teacherId,
          },
        });
        const quiz = await tx.learningQuiz.create({
          data: {
            trainingClassId: cls.id,
            assessmentId: quizAssessment.id,
            title: quizAssessment.title,
            description: 'Thời lượng 15 phút, 6 câu hỏi trắc nghiệm chuẩn chương trình.',
            opensAt: addDays(today, -10),
            dueAt: addDays(today, 10),
            durationMinutes: 15,
            attemptLimit: 2,
            isPublished: true,
            publishedAt: addDays(today, -10),
            createdById: cls.teacherId,
          },
        });
        for (let pos = 0; pos < qs.length; pos++) {
          await tx.learningQuizQuestion.create({
            data: { quizId: quiz.id, questionId: qs[pos].id, position: pos + 1, points: 1 },
          });
        }
        // Attempts for first 2 students
        for (let ei = 0; ei < Math.min(2, clsEnrs.length); ei++) {
          const score = 5 - ei;
          const attempt = await tx.learningQuizAttempt.create({
            data: {
              quizId: quiz.id,
              enrollmentId: clsEnrs[ei].id,
              attemptNumber: 1,
              status: 'SUBMITTED',
              startedAt: addDays(today, -3),
              expiresAt: addDays(today, -3),
              submittedAt: addDays(today, -3),
              score,
            },
          });
          for (let pos = 0; pos < qs.length; pos++) {
            const isCorrect = pos < score;
            const selected = isCorrect ? qs[pos].correctOptionIndex : (qs[pos].correctOptionIndex + 1) % 4;
            await tx.learningQuizAttemptAnswer.create({
              data: {
                attemptId: attempt.id,
                questionId: qs[pos].id,
                position: pos + 1,
                promptSnapshot: qs[pos].prompt,
                optionsSnapshot: qs[pos].options,
                correctOptionIndex: qs[pos].correctOptionIndex,
                selectedOptionIndex: selected,
                pointsPossible: 1,
                pointsAwarded: isCorrect ? 1 : 0,
              },
            });
          }
          if (qi !== 2) {
            await tx.assessmentResult.create({
              data: {
                assessmentId: quizAssessment.id,
                enrollmentId: clsEnrs[ei].id,
                score,
                feedback: 'Hoàn thành tốt bài kiểm tra trắc nghiệm.',
                recordedById: cls.teacherId,
              },
            });
          }
        }
      }

      // 13. Completed classes: Final grades, Certificates (LEX-2026-0001..0008), Course Reviews (8)
      const reviewComments = [
        'Giáo viên sửa bài Writing rất kỹ, giúp mình tăng từ 4.5 lên 5.5 sau đúng một khóa học.',
        'Lịch học buổi tối hợp lý cho người đi làm, tài liệu và bài tập trên cổng LMS rất dễ theo dõi.',
        'Không khí lớp học cởi mở, cô giáo tạo nhiều tình huống giao tiếp thực tế để luyện phản xạ.',
        'Phòng học sạch sẽ, âm thanh nghe rõ và đội ngũ học vụ hỗ trợ xếp lịch học bù nhanh chóng.',
        'Lộ trình bài bản, mỗi tuần đều có nhận xét tiến độ cụ thể giúp mình biết cần cải thiện kỹ năng nào.',
        'Giảng viên tận tâm, giải thích ngữ pháp dễ hiểu và bám sát đề thi thực tế.',
        'Rất hài lòng với cách theo dõi điểm danh và kết quả học tập minh bạch trên hệ thống.',
        'Khóa học chất lượng, mình tự tin hơn nhiều khi thuyết trình và trao đổi với khách hàng nước ngoài.',
      ];
      const completedEnrs = enrollments.filter((e) => e.status === 'COMPLETED');
      for (let i = 0; i < completedEnrs.length; i++) {
        const enr = completedEnrs[i];
        const cls = classByCode.get(enr.classCode);
        await tx.enrollmentGrade.create({
          data: {
            enrollmentId: enr.id,
            score: 8.0 + (i % 4) * 0.4,
            feedback: 'Hoàn thành xuất sắc mục tiêu đầu ra của khóa học, tham gia tích cực.',
            recordedById: cls.teacherId,
          },
        });
        await tx.learningCertificate.create({
          data: {
            enrollmentId: enr.id,
            verificationCode: `LEX-2026-${String(i + 1).padStart(4, '0')}`,
            issuedById: staffs[0].id,
            issuedAt: addDays(today, -12 + (i % 4)),
          },
        });
        await tx.courseReview.create({
          data: {
            enrollmentId: enr.id,
            rating: i === 3 ? 4 : 5,
            comment: reviewComments[i % reviewComments.length],
            createdAt: addDays(today, -10 + i),
          },
        });
      }

      // 14. Admission Leads (12) covering all 8 statuses + Activities
      const leadDefs = [
        { fullName: 'Nguyễn Thanh Hải', phone: '0901556601', email: 'thanhhai.qt@gmail.com', source: 'WEBSITE', desiredLevel: 'B2', status: 'NEW', course: 'IEL-INT' },
        { fullName: 'Trần Ngọc Bích', phone: '0901556602', email: 'ngocbich.qt@gmail.com', source: 'FACEBOOK', desiredLevel: 'A2', status: 'NEW', course: 'TOE-500' },
        { fullName: 'Lê Quốc Đạt', phone: '0901556603', email: 'quocdat.qt@gmail.com', source: 'HOTLINE', desiredLevel: 'B1', status: 'CONTACTED', course: 'COM-B1' },
        { fullName: 'Phạm Hoàng Yến', phone: '0901556604', email: 'hoangyen.qt@gmail.com', source: 'WEBSITE', desiredLevel: 'B2', status: 'CONTACTED', course: 'IEL-FND' },
        { fullName: 'Võ Minh Quân', phone: '0901556605', guardianName: 'Võ Thị Thu', guardianPhone: '0909887701', source: 'REFERRAL', desiredLevel: 'Pre-A1', status: 'TRIAL_SCHEDULED', course: 'CAM-STA', trialCls: 'CAM-STA-2601' },
        { fullName: 'Đặng Gia Linh', phone: '0901556606', guardianName: 'Đặng Văn Bình', guardianPhone: '0909887702', source: 'WALK_IN', desiredLevel: 'A1', status: 'TRIAL_SCHEDULED', course: 'CAM-MOV', trialCls: 'CAM-MOV-2601' },
        { fullName: 'Huỳnh Anh Khoa', phone: '0901556607', email: 'anhkhoa.qt@gmail.com', source: 'WEBSITE', desiredLevel: 'B2', status: 'TRIAL_COMPLETED', course: 'TOE-700', trialCls: 'TOE-700-2601' },
        { fullName: 'Đỗ Thị Cẩm Tú', phone: '0901556608', email: 'camtu.qt@gmail.com', source: 'FACEBOOK', desiredLevel: 'B2', status: 'PLACEMENT_ASSESSED', course: 'IEL-INT', placementLevel: '5.5' },
        { fullName: 'Bùi Xuân Trường', phone: '0901556609', email: 'xuantruong.qt@gmail.com', source: 'WEBSITE', desiredLevel: 'B2', status: 'PLACEMENT_ASSESSED', course: 'COM-B2', placementLevel: 'B1+' },
        { fullName: 'Ngô Minh Châu', phone: '0901556610', email: 'minhchau.qt@gmail.com', source: 'REFERRAL', desiredLevel: 'C1', status: 'ENROLLMENT_PENDING', course: 'IEL-MAS' },
        { fullName: 'Nguyễn Hoàng Nam', phone: '0362002001', email: 'hoangnam.sv@gmail.com', source: 'WEBSITE', desiredLevel: 'B1', status: 'ENROLLED', course: 'COM-B1', linkedEnrollmentId: enrollments[12].id },
        { fullName: 'Trần Hữu Phước', phone: '0901556612', email: 'huuphuoc.qt@gmail.com', source: 'FACEBOOK', desiredLevel: 'A1', status: 'LOST', course: 'COM-A1', closedReason: 'Chưa sắp xếp được lịch học buổi tối trong tháng này.' },
      ];
      for (let i = 0; i < leadDefs.length; i++) {
        const ld = leadDefs[i];
        const lead = await tx.admissionLead.create({
          data: {
            fullName: ld.fullName,
            phone: ld.phone,
            email: ld.email ?? null,
            guardianName: ld.guardianName ?? null,
            guardianPhone: ld.guardianPhone ?? null,
            source: ld.source,
            desiredLevel: ld.desiredLevel,
            status: ld.status,
            consultationAt: ld.status !== 'NEW' ? addDays(today, -6 + (i % 5)) : null,
            trialAt: ld.trialCls ? addDays(today, ld.status === 'TRIAL_COMPLETED' ? -2 : 4) : null,
            trialClassId: ld.trialCls ? classByCode.get(ld.trialCls).id : null,
            placementLevel: ld.placementLevel ?? null,
            placementNotes: ld.placementLevel ? `Đạt đầu vào ${ld.placementLevel}, phù hợp lộ trình đề xuất.` : null,
            closedReason: ld.closedReason ?? null,
            interestCourseId: courseByCode.get(ld.course).id,
            linkedEnrollmentId: ld.linkedEnrollmentId ?? null,
            createdById: staffs[1 + (i % 2)].id,
          },
        });
        await tx.admissionLeadActivity.create({
          data: {
            leadId: lead.id,
            actorId: staffs[1 + (i % 2)].id,
            type: ld.status === 'TRIAL_SCHEDULED' ? 'TRIAL_SCHEDULED' : ld.status === 'PLACEMENT_ASSESSED' ? 'PLACEMENT_ASSESSED' : 'CONSULTATION',
            details: `Đã tiếp nhận nhu cầu khóa ${ld.course} và tư vấn lịch khai giảng cơ sở Quận 10.`,
            scheduledAt: ld.trialCls ? addDays(today, 4) : null,
          },
        });
      }

      // 15. Tuition Adjustments (4) & Payments (~36 across CASH, BANK_TRANSFER, VNPAY)
      for (let i = 0; i < 4; i++) {
        await tx.tuitionAdjustment.create({
          data: {
            requestKey: randomUUID(),
            enrollmentId: enrollments[i].id,
            actorId: admins[0].id,
            kind: 'DISCOUNT',
            amount: -300000,
            reason: i < 2 ? 'Ưu đãi 2 anh chị em ruột cùng theo học tại Lexis Academy' : 'Ưu đãi đăng ký sớm trước khai giảng 14 ngày',
          },
        });
      }

      for (let i = 0; i < enrollments.length; i++) {
        const enr = enrollments[i];
        if (enr.status === 'WAITLISTED' || enr.status === 'TRANSFERRED') continue;
        const discount = i < 4 ? 300000 : 0;
        const netFee = Math.max(0, enr.courseFee - discount);
        if (enr.status === 'COMPLETED' || i % 3 === 0) {
          await tx.payment.create({
            data: {
              enrollmentId: enr.id,
              amount: netFee,
              provider: i % 2 === 0 ? 'VNPAY' : 'BANK_TRANSFER',
              providerTransactionId: i % 2 === 0 ? `VNP2026${String(10000 + i)}` : `BT2026${String(10000 + i)}`,
              status: 'SUCCESS',
              paidAt: addDays(today, -20 + (i % 10)),
            },
          });
        } else if (enr.status === 'CONFIRMED' && i % 3 === 1) {
          // Paid 50% + pending remaining
          const half = Math.round(netFee / 2 / 50000) * 50000;
          await tx.payment.create({
            data: {
              enrollmentId: enr.id,
              amount: half,
              provider: 'CASH',
              status: 'SUCCESS',
              paidAt: addDays(today, -15),
            },
          });
          await tx.payment.create({
            data: {
              enrollmentId: enr.id,
              amount: netFee - half,
              provider: 'BANK_TRANSFER',
              status: 'PENDING',
            },
          });
        } else if (enr.status === 'PENDING') {
          await tx.payment.create({
            data: {
              enrollmentId: enr.id,
              amount: netFee,
              provider: 'VNPAY',
              providerTransactionId: `VNP2026PEND${String(i).padStart(3, '0')}`,
              status: 'PENDING',
            },
          });
        } else {
          await tx.payment.create({
            data: {
              enrollmentId: enr.id,
              amount: netFee,
              provider: 'CASH',
              status: 'SUCCESS',
              paidAt: addDays(today, -10),
            },
          });
        }
      }

      // 16. Notifications (for all 5 roles)
      const notifEntries = [
        { user: admins[0], type: 'SUPPORT_TICKET_CREATED', source: 'SUPPORT_TICKET', title: 'Yêu cầu hỗ trợ kỹ thuật mới', message: 'Phụ huynh Nguyễn Văn Hùng gửi câu hỏi về tài khoản liên kết.', href: '#support-center' },
        { user: staffs[0], type: 'SESSION_CHANGE_REQUESTED', source: 'SESSION_CHANGE_REQUEST', title: 'Đề xuất đổi lịch từ giáo viên', message: 'Cô Nguyễn Thị Lan Anh đề xuất dời buổi 6 lớp IEL-FND-2601.', href: '#session-operations' },
        { user: staffs[0], type: 'LEAVE_REQUESTED', source: 'LEAVE_REQUEST', title: 'Đơn xin nghỉ học chờ duyệt', message: 'Có 2 đơn xin nghỉ mới cần bộ phận đào tạo xác nhận.', href: '#staff-leave-requests' },
        { user: teachers[0], type: 'CLASS_ASSIGNMENT_UPDATED', source: 'TRAINING_CLASS', title: 'Lịch giảng dạy tuần này', message: 'Lớp IELTS Foundation 5.5 buổi 5 đã chuyển sang phòng P.302.', href: '#schedule-calendar' },
        { user: students[14], type: 'ASSIGNMENT_PUBLISHED', source: 'LEARNING_CONTENT', title: 'Bài tập mới lớp IELTS Foundation 5.5', message: 'Cô Lan Anh vừa đăng Bài tập tuần 4 – hạn nộp sau 7 ngày.', href: '#student-learning' },
        { user: students[14], type: 'GRADE_UPDATED', source: 'GRADE', title: 'Đã công bố điểm Bài tập tuần 2', message: 'Điểm của bạn đã được cập nhật trong bảng kết quả học tập.', href: '#student-grades' },
        { user: parents[0], type: 'ATTENDANCE_UPDATED', source: 'ATTENDANCE', title: 'Cập nhật chuyên cần của con', message: 'Bé Nguyễn Minh Khang và Nguyễn Bảo Châu đã điểm danh đầy đủ buổi học gần nhất.', href: '#parent-attendance' },
      ];
      for (let i = 0; i < notifEntries.length; i++) {
        const n = notifEntries[i];
        await tx.notification.create({
          data: {
            recipientId: n.user.id,
            type: n.type,
            sourceType: n.source,
            sourceId: `seed-src-${i + 1}`,
            dedupeKey: `seed-notif-${i + 1}`,
            title: n.title,
            message: n.message,
            href: n.href,
          },
        });
      }

      // 17. Support Tickets (5) + Messages
      const ticketDefs = [
        { requester: parents[0], assignee: staffs[0], category: 'CLASS_SCHEDULE', status: 'OPEN', subject: 'Hỏi lịch học bù cho bé Minh Khang', body: 'Gia đình muốn hỏi lịch học bù tuần sau cho lớp Cambridge Starters.', reply: 'Bộ phận học vụ đã tiếp nhận và sẽ gửi khung giờ học bù phù hợp trong chiều nay.' },
        { requester: students[14], assignee: staffs[3], category: 'PAYMENT', status: 'IN_PROGRESS', subject: 'Xuất biên nhận đóng học phí đợt 1', body: 'Em cần biên nhận thanh toán học phí lớp IELTS Foundation để lưu hồ sơ.', reply: 'Kế toán đang đối chiếu mã giao dịch và sẽ gửi bản PDF trong ngày.' },
        { requester: students[22], assignee: admins[0], category: 'ACCOUNT', status: 'WAITING_ON_USER', subject: 'Cập nhật số điện thoại nhận thông báo', body: 'Mình đổi số điện thoại mới, nhờ kiểm tra giúp đồng bộ tài khoản.', reply: 'Anh có thể cập nhật trực tiếp tại mục Hồ sơ cá nhân hoặc xác nhận số mới tại đây.' },
        { requester: teachers[1], assignee: staffs[0], category: 'LEARNING', status: 'RESOLVED', subject: 'Bổ sung tài liệu nghe Cambridge 19 cho lớp IELTS', body: 'Đề nghị mở thêm dung lượng đính kèm file audio cho lớp IEL-INT-2601.', reply: 'Đã cập nhật xong và xác nhận giáo viên tải lên bình thường.' },
        { requester: parents[1], assignee: staffs[1], category: 'TRAINING', status: 'CLOSED', subject: 'Tư vấn lên lớp Cambridge Flyers cho bé Gia Huy', body: 'Sau khi xong khóa Movers bé có cần kiểm tra lại đầu vào không?', reply: 'Bé đạt trên 8.0 điểm cuối khóa sẽ được chuyển thẳng lên lớp Flyers không cần thi lại.' },
      ];
      for (const tk of ticketDefs) {
        const ticket = await tx.supportTicket.create({
          data: {
            subject: tk.subject,
            category: tk.category,
            status: tk.status,
            requesterId: tk.requester.id,
            assigneeId: tk.assignee.id,
            resolvedAt: tk.status === 'RESOLVED' || tk.status === 'CLOSED' ? addDays(today, -2) : null,
          },
        });
        await tx.supportTicketMessage.create({
          data: { ticketId: ticket.id, senderId: tk.requester.id, body: tk.body, isInternal: false },
        });
        await tx.supportTicketMessage.create({
          data: { ticketId: ticket.id, senderId: tk.assignee.id, body: tk.reply, isInternal: false },
        });
      }

      // 18. Audit Logs (8)
      const auditEntries = [
        { actor: admins[0], method: 'POST', route: '/api/programs', statusCode: 201 },
        { actor: staffs[0], method: 'POST', route: '/api/training-classes', statusCode: 201 },
        { actor: staffs[0], method: 'PATCH', route: '/api/enrollments/confirm', statusCode: 200 },
        { actor: staffs[3], method: 'POST', route: '/api/payments', statusCode: 201 },
        { actor: teachers[0], method: 'PUT', route: '/api/attendance', statusCode: 200 },
        { actor: staffs[0], method: 'POST', route: '/api/learning/certificates/issue', statusCode: 201 },
        { actor: staffs[1], method: 'POST', route: '/api/admissions/leads', statusCode: 201 },
        { actor: admins[0], method: 'POST', route: '/api/payments/tuition-adjustments', statusCode: 201 },
      ];
      for (const a of auditEntries) {
        await tx.auditLog.create({
          data: {
            actorId: a.actor.id,
            actorRole: a.actor.role,
            httpMethod: a.method,
            route: a.route,
            statusCode: a.statusCode,
          },
        });
      }

      return {
        accountCount: createdUsers.length,
        programCount: PROGRAMS.length,
        courseCount: COURSES.length,
        roomCount: ROOMS.length,
        classCount: classDefs.length,
        enrollmentCount: enrollments.length,
        accounts: DEMO_USERS.map(({ email, role }) => ({ email, role })),
      };
    },
    { maxWait: 15000, timeout: 60000 },
  );
}

async function main() {
  if (process.env.DEMO_SEED_ENABLED !== 'true') {
    throw new DemoSeedSafetyError(
      'Demo seeding is opt-in. Set DEMO_SEED_ENABLED=true to continue.',
    );
  }
  if (!process.env.DEMO_SEED_PASSWORD) {
    throw new DemoSeedSafetyError(
      'Set DEMO_SEED_PASSWORD in the current shell; the seed does not read or print it from a file.',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new DemoSeedSafetyError(
      'Set DATABASE_URL in the current shell. The demo seed does not load .env automatically.',
    );
  }

  const { PrismaPg } = require('@prisma/adapter-pg');
  const { PrismaClient } = require(fileURLToPath(
    new URL('../dist/generated/prisma/client.js', import.meta.url),
  ));
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    if (process.env.DEMO_SEED_RESET === 'true') {
      await resetDatabase(prisma);
      console.log('Cleared existing records before seeding.');
    }
    const summary = await seedDemoData(prisma, process.env.DEMO_SEED_PASSWORD);
    console.log(
      `Seeded Lexis Academy TP.HCM: ${summary.accountCount} users, ${summary.programCount} programs, ${summary.courseCount} courses, ${summary.roomCount} rooms, ${summary.classCount} classes, ${summary.enrollmentCount} enrollments.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    if (error instanceof DemoSeedSafetyError) {
      console.error(error.message);
    } else {
      console.error('Demo seed failed:', error?.message ?? error);
    }
    process.exitCode = 1;
  });
}
