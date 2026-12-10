# Lexis Academy - Hệ thống Quản lý Đào tạo Trung tâm Ngoại ngữ

Ứng dụng web quản lý đào tạo (EMS) kết hợp học tập trực tuyến (LMS) xây dựng trên **React + TypeScript + Vite**, **NestJS + Prisma ORM** và **PostgreSQL 17**.

## Cấu trúc thư mục
- `backend/`: Máy chủ RESTful API (NestJS, Prisma ORM, 29 migrations, kịch bản khởi tạo dữ liệu môi trường `prisma/seed-demo.mjs`).
- `frontend/`: Giao diện Web (React 19, TypeScript, Vite 8) gồm Website công khai và cổng nội bộ 5 vai trò.
- `compose.yaml`: Cấu hình khởi chạy cụm dịch vụ bằng Docker Compose.
- `tai-khoan-demo-5-vai-tro.txt`: Danh sách tài khoản mẫu 5 vai trò để đăng nhập và trình diễn.

## Hướng dẫn khởi chạy nhanh

### Cách 1: Chạy cục bộ (Node.js 20+ & PostgreSQL 17)
1. Tạo tệp `backend/.env` từ `backend/.env.example` và cấu hình `DATABASE_URL` trỏ tới cơ sở dữ liệu PostgreSQL.
2. Cài đặt phụ thuộc, chạy migration và nạp dữ liệu môi trường:
   ``powershell
   cd backend
   npm ci
   npx prisma generate --config prisma7.config.ts
   npm run db:migrate
   npm run db:seed:demo
   npm run start:dev
   ``
3. Mở terminal thứ hai để chạy Frontend:
   ``powershell
   cd frontend
   npm ci
   npm run dev
   ``
4. Truy cập `http://localhost:5173` (Website công khai) hoặc `http://localhost:5173/login` (Đăng nhập cổng nội bộ).

### Cách 2: Chạy bằng Docker Compose
1. Tạo tệp `.env` ở thư mục gốc từ `.env.example` và `backend/.env` từ `backend/.env.example`.
2. Chạy lệnh:
   ``powershell
   docker compose up --build
   ``
