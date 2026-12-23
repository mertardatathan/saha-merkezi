# Saha Merkezi — Turf Management System (DBMS Final Project)

A full-stack **Artificial Turf (Halı Saha) Reservation, Tactical Squad Builder, Mercenary Marketplace & Tournament Management System** built with **Microsoft SQL Server (T-SQL)**, **ASP.NET Core 8 Web API**, and **React 18 (Vite)** with bilingual **TR / EN** interface support.

> **Security Note:** This repository is the clean **source & SQL submission package** for DBMS Final Project collaboration, reporting, and demonstration. No production secrets, hosting profiles, SMTP credentials, or live user password hashes are committed.

---

## 1. Final Project Submission Checklist

Each group must prepare and upload a **single ZIP archive** (one submission per group) containing all required deliverables. The submitted source code **must exactly match the version demonstrated** during the live demonstration.

| Deliverable | Location in Repository | Status / Notes |
| :--- | :--- | :--- |
| **Final Project Report (PDF, English)** | *(Prepared using the instructor's report template and placed at ZIP root)* | Must be written in English; use `?lang=en` (or header **TR / EN** toggle) for clean English UI screenshots. |
| **Complete Application Source Code** | `backend/TurfManagement.Api/` & `frontend/` | ASP.NET Core 8 Web API (raw parameterized `Microsoft.Data.SqlClient` SQL — no ORM) + React 18 Vite SPA. |
| **All SQL Scripts (Schema, Seed, Cascade & Verify)** | `database/01_*.sql` – `database/17_*.sql` | Includes table definitions, `CHECK`/`UNIQUE`/`FK` constraints, filtered indexes, triggers, views, stored procedures, cascading operations (`16`), and automated final verification (`17`). |
| **Setup & Run Instructions** | `README.md` & `backend/TurfManagement.Api/appsettings.Example.json` | Step-by-step SQL Server, backend API, and frontend setup instructions below. |
| **Previous Phase & Term Project Compliance** | All Phase 1–3 requirements integrated | Normalized relational schema (21 tables), atomic transactions, audit logging (`Sql_Query_Logs`), role-based access control. |

### Packaging the Single ZIP Archive

Before uploading to the course portal, combine the following into one archive (e.g., `GroupX_SahaMerkezi_FinalProject.zip`):

1. `Final_Project_Report.pdf` *(English report using the provided template)*
2. `database/` *(all SQL scripts `01` through `17`)*
3. `backend/` *(exclude `bin/`, `obj/`, `Logs/`, `appsettings.Development.json`, `appsettings.Production.json`, and `Properties/PublishProfiles/`)*
4. `frontend/` *(exclude `node_modules/`)*
5. `README.md` and `TurfManagementSystem.sln`

> **Version Consistency Reminder:** Do not modify the codebase after zipping and submitting unless you re-upload the exact version you will run during the demonstration.

---

## 2. Final Project Demonstration Guide

- **Demonstration Schedule Sheet:** [View Scheduled Hours (Google Sheets)](https://docs.google.com/spreadsheets/d/1NMzL99Z8jC_B1Ax7L9abo7IHyp8gtMspTnkzDRZSPiA/edit?gid=1142478849#gid=1142478849)
- **No PowerPoint Slides Required:** You will explain the project directly by showing the source code, database objects in SSMS, and running the live web application.
- **Team Participation:** All group members must be present, actively participate, and be familiar with the entire codebase, database schema, SQL queries, and implementation decisions for Q&A.
- **Pre-Demo Readiness:** Start SQL Server (`.\SQLEXPRESS`), verify `TurfManagementDB` is populated (`01`–`16`), launch the backend + frontend, and switch the header toggle to **EN** (or open `http://localhost:5050/?lang=en`) **before** your scheduled slot.

### Recommended Live Demo Flow (DBMS Functionality Walkthrough)

1. **Bilingual UI & Role-Separated Portals (`TR / EN` Toggle):**
   - Switch to **EN** via the top-right `TR / EN` button.
   - Show the 3 distinct role portals: **Player / Guest**, **Facility_Owner**, and **Admin**.
2. **Database Schema, Constraints & Cascading Operations (`01_Create_Database_and_Tables.sql` + `06..16`):**
   - Show table definitions (21 tables), `PRIMARY KEY`, `FOREIGN KEY`, `CHECK`, `UNIQUE`, filtered unique indexes (`CON-01`, `CON-09`), and cascading rules (`16_Cascading_Operations.sql`):
     - `ON DELETE CASCADE` on `Pitch_Time_Slots -> Pitches`, `Team_Members -> Teams`, `Mercenary_Applications -> Mercenary_Listings`, and `Match_Squad_Pool -> Matches`.
     - `ON DELETE SET NULL` on `Sql_Query_Logs -> Users` so audit trails survive user removal.
     - `NO ACTION` preserved on financial/historical links (e.g., `Reservations -> Pitches`) so parent deletes cannot silently destroy historical records.
3. **Atomic Booking & Concurrency Control (`sp_CreateAtomicReservation` + `CON-01`):**
   - Book a weekly pitch slot under **Pitches** and explain how `UPDLOCK, HOLDLOCK` + filtered unique index prevent double-booking race conditions and automatically initialize the linked match record.
   - Show past-slot booking prevention (`Error 50025`).
4. **Tactical Squad Board, Split Fees & Stored Procedures (`sp_RecalculateMatchSplitFees`, `sp_CompleteMatchAndLogScores`, `sp_RecalculatePlayerCalibration`):**
   - Open **Match Squads**, drag-and-drop players on the 23-slot Football Manager grid, assign a team captain, move a player to the squad pool, and show automatic per-player fee recalculation and payment status updates.
   - Complete a match (`sp_CompleteMatchAndLogScores`) and submit 1.0–10.0 peer ratings to demonstrate OVR form calibration (`-2..+2`) and reliability updates (`sp_RecalculatePlayerCalibration` + `trg_PostMatchReviews_RatingAndMvp`).
5. **Mercenary Marketplace & Constraint Triggers (`CON-02`, `vw_Open_Mercenary_Marketplace`, `sp_ApproveMercenaryApplicant`):**
   - Open **Find Player**, create a listing for an open slot, and explain how database triggers enforce minimum OVR, reliability floor (`>= 60%`), duplicate-application prevention, and self-application blocking.
6. **Facility Owner Portal & Tournament Automation (`trg_Matches_TournamentStandings`):**
   - Sign in as `Facility_Owner`, configure optional **Prime Time** pricing (custom start hour & multiplier), start a tournament, generate fixtures, enter a final score, and show **`vw_Tournament_Live_Standings`** updating points/goal difference automatically.
7. **Live SQL Audit Console (`dbo.Sql_Query_Logs`):**
   - Sign in as `Admin` and open **System & Logs** to display every raw parameterized SQL query executed during the live demo (logged automatically by `SqlDbExecutor.cs`), along with operation codes, execution latency (ms), and parameters.

---

## 3. Tech Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| **Database** | Microsoft SQL Server (T-SQL: 21 Tables, Constraints, Filtered Indexes, 5 Cascading FKs, 8 Triggers, 5 Views, 5 Stored Procedures) |
| **Backend API** | ASP.NET Core 8 Web API (`Microsoft.Data.SqlClient` raw parameterized SQL — no ORM) |
| **Frontend SPA** | React 18 + Vite (TR/EN i18n context, dark/light themes, drag-and-drop tactical board, 9:16 Canvas Story PNG export, browser history sync) |
| **Security** | PBKDF2-SHA256 password hashing, stateless HMAC-SHA256 bearer tokens, rate limiting, 6-digit Email OTP verification & password reset |

---

## 4. Project Structure

```text
TurfManagementSystem/
├── database/                         # Complete T-SQL scripts (01–17)
│   ├── 01_Create_Database_and_Tables.sql          # Core 17 tables, PK/FK, CHECK/UNIQUE constraints, filtered indexes
│   ├── 02_Create_Triggers.sql                     # Integrity, attendance/reliability, waitlist & tournament standings triggers
│   ├── 03_Create_Views_and_Procedures.sql         # 5 Views & atomic stored procedures
│   ├── 04_Seed_Izmir_Dataset.sql                  # Initial seed data
│   ├── 05_Verify_Constraints_and_Transactions.sql # Automated Phase 2 constraint verification script
│   ├── 06..15_*.sql                               # Facilities, player cards, friendships, ratings, OTP, owner fixtures & prime time
│   ├── 16_Cascading_Operations.sql                # 4 ON DELETE CASCADE + 1 ON DELETE SET NULL foreign-key rules
│   └── 17_Verify_Final_Version.sql                # Self-cleaning 13-test final schema & cascade verification suite
├── backend/
│   └── TurfManagement.Api/
│       ├── Controllers/              # Auth, Pitches, Matches, Mercenary, Tournaments, Owner, Friends, Players, System
│       ├── Data/                     # SqlDbExecutor (parameterized queries + dbo.Sql_Query_Logs audit writer)
│       ├── Models/                   # Request/Response DTOs
│       ├── Security/                 # PasswordHasher, TokenService, UsernameHelper
│       ├── Services/                 # EmailService (SMTP OTP)
│       ├── appsettings.json          # Sanitized base config
│       └── appsettings.Example.json  # Local configuration template
├── frontend/
│   ├── index.html
│   └── src/
│       ├── i18n/I18nContext.jsx      # Native React TR / EN bilingual provider & message translator
│       ├── api.js                    # REST client
│       ├── App.jsx                   # Role-separated portals, TR/EN toggle, theme switcher & history sync
│       ├── styles.css                # Design tokens & responsive styles
│       ├── utils/storyExport.js      # 1080x1920 PNG Story/WhatsApp exporter (TR/EN)
│       └── components/               # PitchBooking, TacticalMatch, Mercenary, Tournaments, Friends, Profile, Owner, Admin, QueryLogs
├── design-system/                    # UI/UX reference notes
├── README.md
└── TurfManagementSystem.sln
```

---

## 5. Database Functionalities Summary (For Report & Q&A)

| Category | Objects | Purpose |
| :--- | :--- | :--- |
| **Constraints & Indexes** | `CON-01`–`CON-14`, `CK_*`, `UQ_*`, `UX_Reservations_ActiveSlot`, `UX_Reviews_SingleMvpPerVoter` | Prevent double-booked pitch slots, enforce valid ratings/scores/dates, guarantee unique usernames/emails, enforce single MVP vote per reviewer, and prevent duplicate players in a match or tournament. |
| **Cascading Operations (`16`)** | `FK_PTS_Pitches`, `FK_TM_Teams`, `FK_MA_Listings`, `FK_MSP_Match` (`ON DELETE CASCADE`); `FK_SQL_Users` (`ON DELETE SET NULL`) | Automatically clean up dependent child rows (`Pitch_Time_Slots`, `Team_Members`, `Mercenary_Applications`, `Match_Squad_Pool`) while preserving `Sql_Query_Logs` audit entries on user deletion and blocking unsafe financial deletes (`NO ACTION`). |
| **Triggers (8)** | `trg_MercenaryApplications_Eligibility`, `trg_MatchRosters_CapacityAndOverlap`, `trg_MatchRosters_AttendanceAndStats`, `trg_PostMatchReviews_RatingAndMvp`, `trg_Reservations_CancelWaitlistPromote`, `trg_TeamMembers_TournamentExclusivity`, `trg_TournamentRegistrations_Exclusivity`, `trg_Matches_TournamentStandings` | Enforce reliability/overlap/exclusivity rules, auto-promote waitlisted captains on cancellation, maintain player attendance/stats/OVR/MVP, and recalculate live tournament standings automatically. |
| **Views (5)** | `vw_Available_Pitch_Slots`, `vw_Match_Tactical_Balance`, `vw_Open_Mercenary_Marketplace`, `vw_Tournament_Live_Standings`, `vw_Tournament_Top_Scorers` | Encapsulate complex multi-table joins and aggregations for availability calendars, squad OVR balance, open mercenary listings, league tables, and top scorers. |
| **Stored Procedures (5)** | `sp_CreateAtomicReservation`, `sp_RecalculateMatchSplitFees`, `sp_ApproveMercenaryApplicant`, `sp_CompleteMatchAndLogScores`, `sp_RecalculatePlayerCalibration` | Execute multi-step transactional workflows atomically (`BEGIN TRAN` / `COMMIT` / `ROLLBACK`), recalculate split fees with kuruş rounding, approve mercenary applicants, complete matches, and calibrate peer-reviewed OVR/reliability. |
| **SQL Audit Logging** | `dbo.Sql_Query_Logs` + `SqlDbExecutor.cs` | Automatically records executed SQL statements, operation codes, masked parameter summaries, execution duration (ms), and acting `user_id` to both `dbo.Sql_Query_Logs` (last 5,000 rows) and rotating rolling log files (`Logs/`). |

---

## 6. Setup & Run Instructions

### Step 1: Database Setup (MS SQL Server / SSMS)

1. Start **Microsoft SQL Server Express (`.\SQLEXPRESS`)** or Developer Edition.
2. Open **SSMS** (or use `sqlcmd -S .\SQLEXPRESS -E -C -I`) and run scripts **`01` through `04`** in order.
3. *(Optional Phase 2 verification)* Run `05_Verify_Constraints_and_Transactions.sql` to verify base constraint enforcement directly in SQL Server.
4. Run incremental migration scripts **`06` through `16`** in numerical order against `TurfManagementDB`.
5. *(Recommended final verification)* Run **`17_Verify_Final_Version.sql`** against `TurfManagementDB`. It executes 13 self-cleaning rolled-back tests (`K1`–`K4`, `C1`–`C6`, `F1`–`F3`) verifying CRUD, cascading rules, and business guards — all 13 should return **`PASS`** with zero leftover test rows.
   > **Note on Credentials:** Seed scripts `06`, `13`, and `14` contain placeholder hashes (`PBKDF2$PLACEHOLDER_...`). Register new Player accounts via the **Sign Up** screen (in Development mode without SMTP, the 6-digit OTP is displayed directly in the UI preview box). To promote a local account to `Admin` or `Facility_Owner` for testing/demo, update its `role` column in `dbo.Users`.

### Step 2: Backend API Setup (.NET 8)

1. Copy `backend/TurfManagement.Api/appsettings.Example.json` to `backend/TurfManagement.Api/appsettings.Development.json` *(gitignored)*.
2. Verify `ConnectionStrings:TurfManagementDB` points to your local SQL Server instance (e.g., `Server=.\SQLEXPRESS;Database=TurfManagementDB;Trusted_Connection=True;TrustServerCertificate=True;`).
3. Set `Security:TokenSecret` to any 32+ character string. Leave `Smtp` blank in Development mode to show OTP codes inline for instant local testing.
4. Run the backend:
   ```powershell
   cd backend/TurfManagement.Api
   dotnet run
   ```
   The API starts on **`http://localhost:5050`** and serves the built frontend automatically from `wwwroot/`.

### Step 3: Frontend Development / Production Build (Node.js 18+)

To run Vite in hot-reload dev mode (`http://localhost:5173`, proxied to `http://localhost:5050`):
```powershell
cd frontend
npm install
npm run dev
```
To compile the production bundle directly into `backend/TurfManagement.Api/wwwroot`:
```powershell
cd frontend
npm run build
```

---

## 7. Role Portals Reference

| Role | Navigation Sections (EN / TR) |
| :--- | :--- |
| **Player / Guest** | **Pitches** *(Halı Sahalar)*, **Match Squads** *(Maç Kadroları — All / My Active & Past)*, **Find Player** *(Oyuncu Bul)*, **Tournaments** *(Turnuvalar)*, **Friends** *(Arkadaşlarım)*, **My Profile** *(Profilim — FUT Card Studio & Story PNG)* |
| **Facility_Owner** | **Reservations** *(Rezervasyonlar)*, **Facility & Pitches** *(Tesis & Sahalar — custom Prime Time)*, **Tournaments** *(Turnuvalar — Start Fixtures, Rounds & Score Entry)* |
| **Admin** | **System & Logs** *(Sistem & Loglar — KPIs + live SQL Audit Console)*, **Users & Facilities** *(Kullanıcı & Tesisler — account governance & venue ownership)* |
