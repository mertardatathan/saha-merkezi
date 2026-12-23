# Saha Merkezi — Turf Management System (DBMS Phase 3)

A full-stack **Halı Saha (Artificial Turf) Reservation, Tactical Squad Builder, Mercenary Marketplace & Tournament Management System** built with **MS SQL Server (T-SQL)**, **ASP.NET Core 8 Web API**, and **React 18 (Vite)**.

> **Security Note:** This repository is a clean **project template** for DBMS Phase 3 collaboration and reporting. No production credentials, hosting configs, SMTP passwords, or real user password hashes are committed.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Database** | Microsoft SQL Server (T-SQL: Tables, Constraints, Triggers, Views, Stored Procedures, Filtered Indexes) |
| **Backend API** | ASP.NET Core 8 Web API (`Microsoft.Data.SqlClient` raw parameterized SQL — no ORM) |
| **Frontend SPA** | React 18 + Vite (multi-font design tokens, light/dark themes, drag-and-drop tactical board, Canvas 9:16 Story PNG export) |
| **Security** | PBKDF2 password hashing, stateless HMAC-SHA256 bearer tokens, rate limiting, email OTP verification |

---

## Project Structure

```text
TurfManagementSystem/
├── database/                         # T-SQL schema, triggers, views, procedures & incremental migrations (01–15)
│   ├── 01_Create_Database_and_Tables.sql
│   ├── 02_Create_Triggers.sql
│   ├── 03_Create_Views_and_Procedures.sql
│   ├── 04_Seed_Izmir_Dataset.sql
│   ├── 05_Verify_Constraints_and_Transactions.sql
│   └── 06..15_*.sql                  # Feature extensions & migrations
├── backend/
│   └── TurfManagement.Api/
│       ├── Controllers/              # Auth, Pitches, Matches, Mercenary, Tournaments, Owner, Friends, Players, System
│       ├── Data/                     # SqlDbExecutor (parameterized queries + SQL audit logger)
│       ├── Models/                   # Request/Response DTOs
│       ├── Security/                 # PasswordHasher, TokenService, UsernameHelper
│       ├── Services/                 # EmailService (SMTP OTP)
│       ├── appsettings.json          # Sanitized base config
│       └── appsettings.Example.json  # Template for local secrets
├── frontend/
│   ├── index.html
│   └── src/
│       ├── api.js                    # Typed REST wrapper
│       ├── App.jsx                   # Role-separated portals (Player / Facility_Owner / Admin) & browser history sync
│       ├── styles.css                # Design tokens & responsive layout
│       ├── utils/storyExport.js      # 1080x1920 PNG Story/WhatsApp exporter
│       └── components/               # Booking, Tactical Board, Player Card, Tournaments, Owner & Admin dashboards
├── design-system/                    # UI/UX reference notes
└── TurfManagementSystem.sln
```

---

## Key DBMS Features (Phase 3 Highlights)

- **Integrity & Concurrency Constraints:**
  - `CON-01`: Filtered unique index & transactional pessimistic locking (`UPDLOCK, HOLDLOCK`) prevent double-booking a pitch slot.
  - `CON-02`: Mercenary eligibility trigger enforces reliability floor (`>= 60%`) and skill threshold.
  - `CON-03 / CON-04`: Roster capacity and overlapping match slot checks via `AFTER INSERT, UPDATE` triggers.
  - `CON-07`: Tournament team/player exclusivity trigger prevents duplicate registration in the same tournament.
- **Automated Triggers & Stored Procedures:**
  - `sp_CreateAtomicReservation` — Atomic reservation + match creation.
  - `sp_RecalculateMatchSplitFees` — Dynamic per-player pitch fee splitting.
  - `trg_Matches_TournamentStandings` — Automatic league table recalculation when fixture scores are completed.
  - `trg_MatchRosters_AttendanceAndStats` — Attendance, no-show penalties, and reliability score updates.
- **Views:** `vw_Available_Pitch_Slots`, `vw_Match_Tactical_Balance`, `vw_Open_Mercenary_Marketplace`, `vw_Tournament_Live_Standings`, `vw_Tournament_Top_Scorers`.
- **SQL Query Audit Log:** `dbo.Sql_Query_Logs` captures executed operations, SQL text, parameters, and latency (visible inside the Admin Portal).

---

## Local Setup (For Teammates)

### 1. Database Setup (MS SQL Server / SSMS)
1. Ensure **SQL Server Express (`.\SQLEXPRESS`)** is running.
2. Execute scripts **`01` through `04`** in order (and `05` to verify constraints).
3. For the latest application features (player cards, friendships, squad pool, ratings, fixtures), execute incremental scripts **`06` through `15`** in order on `TurfManagementDB`.
   > Note: Placeholder hashes (`PBKDF2$PLACEHOLDER_...`) are used in scripts `06`, `13`, and `14`. Register accounts through the UI (or generate a PBKDF2 hash via `PasswordHasher`) to log in locally.

### 2. Backend Configuration
1. Copy `backend/TurfManagement.Api/appsettings.Example.json` to `appsettings.Development.json` *(gitignored)*.
2. Set `ConnectionStrings:TurfManagementDB` to your local SQL Server instance.
3. Optional: Set `Security:TokenSecret` (32+ chars). Leave `Smtp` empty in Development mode to print OTP codes in the response preview.
4. Run the API:
   ```powershell
   cd backend/TurfManagement.Api
   dotnet run
   ```

### 3. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
For production bundling into `backend/TurfManagement.Api/wwwroot`:
```powershell
cd frontend
npm run build
```

---

## Role Portals

| Role | Available Sections |
| :--- | :--- |
| **Player / Guest** | Halı Sahalar (weekly calendar, reviews, top 5 regulars), Maç Kadroları (FM drag-drop board, captain assignment, squad pool, Story PNG export), Oyuncu Bul, Turnuvalar, Arkadaşlarım, Profilim (player card studio) |
| **Facility_Owner** | Rezervasyonlar, Tesis & Sahalar (configurable Prime Time start hour & multiplier), Turnuvalar (start tournament, fixtures, score entry) |
| **Admin** | Sistem & Loglar (KPIs + live SQL query audit), Kullanıcı & Tesisler (account status & facility ownership) |
