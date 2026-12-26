# 🌱 EcoTrack — Smart Waste Management System

A full-stack Smart Waste Management System built with **Node.js, Express 5, MySQL, Socket.IO, Leaflet.js, and Chart.js**.

## Key Features
- **JWT-Based RBAC** (`citizen`, `collector`, `admin`) with `bcryptjs` password hashing and protected REST routes.
- **Transactional Report-to-Collection Workflow** using MySQL transactions:
  - Scheduling a pickup automatically sets `waste_reports.status = 'assigned'`.
  - Recording a collection atomically marks the pickup `completed`, the report `collected`, and awards **eco-points** to the reporting citizen.
- **Geolocation Mapping (Leaflet.js)**:
  - Interactive location picker map + browser geolocation on waste reports.
  - Color-coded waste hotspot map with popups and report photos.
- **Image Uploads (Multer + Cloudinary)**:
  - Waste report photos & pickup verification proof photos.
  - Automatically uses Cloudinary when credentials are provided, or safely falls back to local `/uploads` storage in development.
- **Analytics Dashboard (Chart.js) & CSV Export**:
  - Waste collected by area (Bar chart), reports by category (Doughnut chart), monthly trends (Line chart), and one-click CSV download.
- **Eco-Points Leaderboard**:
  - Tracks citizen contributions and ranks top eco-warriors.
- **Real-Time & Email Notifications**:
  - In-app notifications pushed live via **Socket.IO**, plus email delivery via **Nodemailer** (gracefully logs to console if SMTP is not configured).
- **Clean MVC Backend Structure**:
  - `config/`, `controllers/`, `middleware/`, `routes/`, `utils/`.

## Setup Instructions

1. **Install Backend Dependencies**
   ```bash
   cd 02-backend
   npm install
   ```

2. **Configure Environment**
   Copy `02-backend/.env.example` values into `02-backend/.env` and set your MySQL credentials & `JWT_SECRET`.
   *(Cloudinary and SMTP keys are optional — local fallbacks work out of the box.)*

3. **Initialize Database**
   - For a fresh database, run `02-backend/schema.sql` in MySQL.
   - For an existing database, the backend automatically runs `ensureSchema()` on startup to add missing columns/tables safely without deleting data.

4. **Start Backend**
   ```bash
   cd 02-backend
   npm run dev
   ```

5. **Open Frontend**
   Visit `http://localhost:5000/app/` (served directly by Express) or open `01-frontend/index.html` with Live Server.

## Key API Endpoints
| Area | Endpoints |
|------|-----------|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/collectors` |
| Categories | `GET /api/categories` |
| Reports | `POST /api/reports` (multipart), `GET /api/reports`, `PUT /api/reports/:id/status`, `PUT /api/reports/edit/:id`, `DELETE /api/reports/:id` |
| Complaints | `POST /api/complaints`, `GET /api/complaints`, `PUT /api/complaints/:id/status`, `DELETE /api/complaints/:id` |
| Pickups | `POST /api/pickups` (tx), `GET /api/pickups`, `PUT /api/pickups/:id/status` (tx), `DELETE /api/pickups/:id` |
| Collections | `POST /api/collections` (tx + proof photo), `GET /api/collections`, `DELETE /api/collections/:id` |
| Dashboard | `GET /api/dashboard/summary`, `GET /api/dashboard/analytics`, `GET /api/dashboard/leaderboard`, `GET /api/dashboard/export/csv` |
| Notifications | `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all` |
