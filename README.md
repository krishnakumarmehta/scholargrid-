# ScholarGrid — Student Management System

A full-stack Student Management System built with React, Bootstrap, Express, MongoDB Native Driver, bcrypt, and JWT authentication.

## Features

- Student registration and email/password login (`/api/auth/register`, `/api/auth/login`)
- Secure password hashing with `bcrypt`
- JWT authentication middleware protecting student routes
- Role-based access control:
  - **Admin**: Create, view, update, and delete student records
  - **Student**: Read-only access to view, search, filter, and sort records
- One-click **Admin Demo** and **Student Demo** login buttons for quick testing
- Automatic MongoDB seeding on startup (`users` and `students` collections, idempotent on restarts)
- Search by name, email, city, or department
- Filter by city, department, marks (`minMarks`), and age range (`minAge`, `maxAge`)
- Sort by marks ascending/descending and **pagination** (`page`, `limit`)

## Requirements

- Node.js (v18+)
- MongoDB Community Server running locally (`mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

## 1. Backend Setup

```bash
cd Backend
npm install
```

Copy `.env.example` to `.env` (already configured for local MongoDB in this workspace):
- `MONGO_URL=mongodb://127.0.0.1:27017`
- `MONGO_DB_NAME=scholargrid`
- `JWT_SECRET=<your-secret>`

Start the backend:

```bash
npm run dev
```

Expected output:
- `Demo accounts and sample student records are ready`
- `MongoDB connected successfully (scholargrid)`
- `ScholarGrid server running on port 3001`

## 2. Frontend Setup

```bash
cd Frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (default: `http://localhost:5173`).

## 3. Demo Accounts

Seeded automatically in MongoDB (`DEMO_LOGIN_ENABLED=true`):

- **Admin Demo**: `admin.demo@scholargrid.local` / `Admin@123` (`role: admin`)
- **Student Demo**: `student.demo@scholargrid.local` / `Student@123` (`role: student`)

Public sign-ups via `/signup` or `POST /api/auth/register` always receive the `student` role.

## 4. API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a student user |
| POST | `/api/auth/login` | Public | Log in and receive JWT |
| POST | `/api/auth/demo-login` | Demo mode | One-click Admin or Student demo JWT |
| GET | `/api/auth/me` | Authenticated | Get logged-in user profile |
| POST | `/api/students` | Admin only | Add a student |
| GET | `/api/students` | Authenticated | List, search, filter, sort & paginate students |
| GET | `/api/students/:id` | Authenticated | Get a single student by ID |
| PUT | `/api/students/:id` | Admin only | Update a student |
| DELETE | `/api/students/:id` | Admin only | Delete a student |

### Query Parameters for `GET /api/students`

```text
GET /api/students?city=Bengaluru
GET /api/students?department=Computer%20Science
GET /api/students?minMarks=80
GET /api/students?minAge=18&maxAge=22
GET /api/students?sortMarks=desc
GET /api/students?search=ananya
GET /api/students?page=1&limit=6
```
