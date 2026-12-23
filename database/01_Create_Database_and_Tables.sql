-- ============================================================================
-- CME 3201 / 3401 Database Management Systems - Term Project Phase 2
-- Artificial Turf Pitch Reservation, Matchmaking and Tournament Management System
-- Script 01: Database Creation & 17 Normalized Tables (16 Core 3NF + Sql_Query_Logs)
-- DBMS: Microsoft SQL Server (MSSQL)
-- ============================================================================
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

USE [master];
GO

IF DB_ID(N'TurfManagementDB') IS NOT NULL
BEGIN
    ALTER DATABASE [TurfManagementDB] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE [TurfManagementDB];
END
GO

CREATE DATABASE [TurfManagementDB];
GO

USE [TurfManagementDB];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- 1. Users (Central authentication & RBAC roles)
-- ============================================================================
CREATE TABLE dbo.Users (
    user_id       INT IDENTITY(1,1) NOT NULL,
    full_name     NVARCHAR(100)     NOT NULL,
    email         VARCHAR(150)      NOT NULL,
    phone_number  VARCHAR(20)       NOT NULL,
    password_hash VARCHAR(255)      NOT NULL,
    role          VARCHAR(30)       NOT NULL,
    is_active     BIT               NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
    created_at    DATETIME2(0)      NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Users PRIMARY KEY CLUSTERED (user_id),
    CONSTRAINT UQ_Users_Email UNIQUE (email),
    CONSTRAINT UQ_Users_Phone UNIQUE (phone_number),
    CONSTRAINT CK_Users_Role CHECK (role IN ('Player', 'Match_Captain', 'Club_Captain', 'Facility_Owner', 'Admin'))
);
GO

-- ============================================================================
-- 2. Player_Profiles (1-to-1 athletic profile, FIFA ratings & Karma score)
-- ============================================================================
CREATE TABLE dbo.Player_Profiles (
    player_id          INT          NOT NULL,
    preferred_position VARCHAR(10)  NOT NULL,
    secondary_position VARCHAR(10)  NULL,
    preferred_foot     VARCHAR(10)  NOT NULL,
    birth_year         SMALLINT     NULL,
    district           NVARCHAR(60) NOT NULL,
    pace_rating        TINYINT      NOT NULL CONSTRAINT DF_PP_Pace DEFAULT (60),
    shooting_rating    TINYINT      NOT NULL CONSTRAINT DF_PP_Shooting DEFAULT (60),
    passing_rating     TINYINT      NOT NULL CONSTRAINT DF_PP_Passing DEFAULT (60),
    defending_rating   TINYINT      NOT NULL CONSTRAINT DF_PP_Defending DEFAULT (60),
    physical_rating    TINYINT      NOT NULL CONSTRAINT DF_PP_Physical DEFAULT (60),
    overall_rating     TINYINT      NOT NULL CONSTRAINT DF_PP_Overall DEFAULT (60),
    reliability_score  TINYINT      NOT NULL CONSTRAINT DF_PP_Reliability DEFAULT (100),
    matches_played     INT          NOT NULL CONSTRAINT DF_PP_MatchesPlayed DEFAULT (0),
    total_goals        INT          NOT NULL CONSTRAINT DF_PP_TotalGoals DEFAULT (0),
    total_assists      INT          NOT NULL CONSTRAINT DF_PP_TotalAssists DEFAULT (0),
    mvp_count          INT          NOT NULL CONSTRAINT DF_PP_MvpCount DEFAULT (0),
    no_show_count      INT          NOT NULL CONSTRAINT DF_PP_NoShowCount DEFAULT (0),
    CONSTRAINT PK_Player_Profiles PRIMARY KEY CLUSTERED (player_id),
    CONSTRAINT FK_PlayerProfiles_Users FOREIGN KEY (player_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION,
    CONSTRAINT CK_PP_PrefPos CHECK (preferred_position IN ('GK', 'DEF', 'MID', 'FWD')),
    CONSTRAINT CK_PP_SecPos CHECK (secondary_position IS NULL OR secondary_position IN ('GK', 'DEF', 'MID', 'FWD')),
    CONSTRAINT CK_PP_Foot CHECK (preferred_foot IN ('Right', 'Left', 'Both')),
    CONSTRAINT CK_PP_BirthYear CHECK (birth_year IS NULL OR birth_year BETWEEN 1950 AND 2018),
    CONSTRAINT CK_PP_Pace CHECK (pace_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Shooting CHECK (shooting_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Passing CHECK (passing_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Defending CHECK (defending_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Physical CHECK (physical_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Overall CHECK (overall_rating BETWEEN 1 AND 100),
    CONSTRAINT CK_PP_Reliability CHECK (reliability_score BETWEEN 0 AND 100),
    CONSTRAINT CK_PP_NonNegStats CHECK (
        matches_played >= 0 AND total_goals >= 0 AND total_assists >= 0 AND mvp_count >= 0 AND no_show_count >= 0
    )
);
GO

-- ============================================================================
-- 3. Facilities (Commercial artificial turf sports complexes)
-- ============================================================================
CREATE TABLE dbo.Facilities (
    facility_id          INT           IDENTITY(1,1) NOT NULL,
    owner_id             INT           NOT NULL,
    facility_name        NVARCHAR(120) NOT NULL,
    city                 NVARCHAR(60)  NOT NULL CONSTRAINT DF_Fac_City DEFAULT (N'İzmir'),
    district             NVARCHAR(60)  NOT NULL,
    address              NVARCHAR(250) NOT NULL,
    latitude             DECIMAL(9,6)  NULL,
    longitude            DECIMAL(9,6)  NULL,
    contact_phone        VARCHAR(20)   NOT NULL,
    has_parking          BIT           NOT NULL CONSTRAINT DF_Fac_Parking DEFAULT (1),
    has_showers          BIT           NOT NULL CONSTRAINT DF_Fac_Showers DEFAULT (1),
    has_cafeteria        BIT           NOT NULL CONSTRAINT DF_Fac_Cafeteria DEFAULT (1),
    has_equipment_rental BIT           NOT NULL CONSTRAINT DF_Fac_Equip DEFAULT (0),
    has_camera_system    BIT           NOT NULL CONSTRAINT DF_Fac_Camera DEFAULT (0),
    is_verified          BIT           NOT NULL CONSTRAINT DF_Fac_Verified DEFAULT (0),
    created_at           DATETIME2(0)  NOT NULL CONSTRAINT DF_Fac_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Facilities PRIMARY KEY CLUSTERED (facility_id),
    CONSTRAINT FK_Facilities_Users FOREIGN KEY (owner_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION
);
GO

-- ============================================================================
-- 4. Pitches (Individual playable fields inside a facility)
-- ============================================================================
CREATE TABLE dbo.Pitches (
    pitch_id          INT           IDENTITY(1,1) NOT NULL,
    facility_id       INT           NOT NULL,
    pitch_name        NVARCHAR(80)  NOT NULL,
    capacity_format   VARCHAR(10)   NOT NULL,
    max_players       TINYINT       NOT NULL,
    surface_type      VARCHAR(40)   NOT NULL CONSTRAINT DF_Pitch_Surface DEFAULT ('FIFA Quality Synthetic Turf'),
    is_indoor         BIT           NOT NULL CONSTRAINT DF_Pitch_Indoor DEFAULT (0),
    base_hourly_price DECIMAL(10,2) NOT NULL,
    is_active         BIT           NOT NULL CONSTRAINT DF_Pitch_Active DEFAULT (1),
    CONSTRAINT PK_Pitches PRIMARY KEY CLUSTERED (pitch_id),
    CONSTRAINT FK_Pitches_Facilities FOREIGN KEY (facility_id) REFERENCES dbo.Facilities(facility_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_Pitches_FacName UNIQUE (facility_id, pitch_name),
    CONSTRAINT CK_Pitches_Format CHECK (capacity_format IN ('6v6', '7v7', '8v8')),
    CONSTRAINT CK_Pitches_MaxPlayersMap CHECK (
        (capacity_format = '6v6' AND max_players = 12) OR
        (capacity_format = '7v7' AND max_players = 14) OR
        (capacity_format = '8v8' AND max_players = 16)
    ),
    CONSTRAINT CK_Pitches_Price CHECK (base_hourly_price > 0)
);
GO

-- ============================================================================
-- 5. Pitch_Time_Slots (Weekly hourly schedule templates & pricing multipliers)
-- ============================================================================
CREATE TABLE dbo.Pitch_Time_Slots (
    slot_id          INT          IDENTITY(1,1) NOT NULL,
    pitch_id         INT          NOT NULL,
    day_of_week      TINYINT      NOT NULL,
    start_time       TIME(0)      NOT NULL,
    end_time         TIME(0)      NOT NULL,
    is_prime_time    BIT          NOT NULL CONSTRAINT DF_PTS_Prime DEFAULT (0),
    price_multiplier DECIMAL(4,2) NOT NULL CONSTRAINT DF_PTS_Multiplier DEFAULT (1.00),
    is_active        BIT          NOT NULL CONSTRAINT DF_PTS_Active DEFAULT (1),
    CONSTRAINT PK_Pitch_Time_Slots PRIMARY KEY CLUSTERED (slot_id),
    CONSTRAINT FK_PTS_Pitches FOREIGN KEY (pitch_id) REFERENCES dbo.Pitches(pitch_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_PTS_PitchDayStart UNIQUE (pitch_id, day_of_week, start_time),
    CONSTRAINT CK_PTS_DayOfWeek CHECK (day_of_week BETWEEN 1 AND 7),
    CONSTRAINT CK_PTS_Multiplier CHECK (price_multiplier BETWEEN 0.50 AND 3.00)
);
GO

-- ============================================================================
-- 6. Reservations (Concrete pitch/date/slot bookings with CON-01 filtered index)
-- ============================================================================
CREATE TABLE dbo.Reservations (
    reservation_id   INT           IDENTITY(1,1) NOT NULL,
    pitch_id         INT           NOT NULL,
    slot_id          INT           NOT NULL,
    organizer_id     INT           NOT NULL,
    reservation_date DATE          NOT NULL,
    total_price      DECIMAL(10,2) NOT NULL,
    deposit_paid     DECIMAL(10,2) NOT NULL CONSTRAINT DF_Res_Deposit DEFAULT (0.00),
    reservation_type VARCHAR(25)   NOT NULL,
    status           VARCHAR(20)   NOT NULL,
    created_at       DATETIME2(0)  NOT NULL CONSTRAINT DF_Res_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Reservations PRIMARY KEY CLUSTERED (reservation_id),
    CONSTRAINT FK_Res_Pitches FOREIGN KEY (pitch_id) REFERENCES dbo.Pitches(pitch_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Res_Slots FOREIGN KEY (slot_id) REFERENCES dbo.Pitch_Time_Slots(slot_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Res_Organizer FOREIGN KEY (organizer_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT CK_Res_Prices CHECK (total_price >= 0 AND deposit_paid >= 0 AND deposit_paid <= total_price),
    CONSTRAINT CK_Res_Type CHECK (reservation_type IN ('Single', 'Recurring_Abone', 'Tournament_Fixture')),
    CONSTRAINT CK_Res_Status CHECK (status IN ('Pending', 'Confirmed', 'Cancelled', 'Completed'))
);
GO

-- CON-01: Zero Double-Booking filtered unique index on active reservations
CREATE UNIQUE NONCLUSTERED INDEX UX_Reservations_ActiveSlot
    ON dbo.Reservations(pitch_id, reservation_date, slot_id)
    WHERE status IN ('Pending', 'Confirmed');
GO

-- NFR-01: Composite search index for < 2s multi-criteria slot queries
CREATE NONCLUSTERED INDEX IX_Reservations_DatePitch
    ON dbo.Reservations(reservation_date, pitch_id, slot_id)
    INCLUDE (status, total_price);
GO

-- ============================================================================
-- 7. Waitlist_Entries (Ordered FIFO queue for full prime-time slots)
-- ============================================================================
CREATE TABLE dbo.Waitlist_Entries (
    waitlist_id    INT          IDENTITY(1,1) NOT NULL,
    pitch_id       INT          NOT NULL,
    slot_id        INT          NOT NULL,
    target_date    DATE         NOT NULL,
    captain_id     INT          NOT NULL,
    queue_position INT          NOT NULL,
    status         VARCHAR(20)  NOT NULL CONSTRAINT DF_WL_Status DEFAULT ('Waiting'),
    created_at     DATETIME2(0) NOT NULL CONSTRAINT DF_WL_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Waitlist_Entries PRIMARY KEY CLUSTERED (waitlist_id),
    CONSTRAINT FK_WL_Pitches FOREIGN KEY (pitch_id) REFERENCES dbo.Pitches(pitch_id) ON DELETE NO ACTION,
    CONSTRAINT FK_WL_Slots FOREIGN KEY (slot_id) REFERENCES dbo.Pitch_Time_Slots(slot_id) ON DELETE NO ACTION,
    CONSTRAINT FK_WL_Captain FOREIGN KEY (captain_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_WL_UniqueCaptainDate UNIQUE (pitch_id, slot_id, target_date, captain_id),
    CONSTRAINT CK_WL_QueuePos CHECK (queue_position >= 1),
    CONSTRAINT CK_WL_Status CHECK (status IN ('Waiting', 'Notified', 'Converted', 'Expired'))
);
GO

-- ============================================================================
-- 8. Teams (Persistent amateur football clubs)
-- ============================================================================
CREATE TABLE dbo.Teams (
    team_id              INT           IDENTITY(1,1) NOT NULL,
    captain_id           INT           NOT NULL,
    team_name            NVARCHAR(100) NOT NULL,
    abbreviation         VARCHAR(10)   NOT NULL,
    logo_url             VARCHAR(255)  NULL,
    primary_jersey_color VARCHAR(30)   NOT NULL,
    home_district        NVARCHAR(60)  NOT NULL,
    team_rating          TINYINT       NOT NULL CONSTRAINT DF_Teams_Rating DEFAULT (65),
    founded_at           DATETIME2(0)  NOT NULL CONSTRAINT DF_Teams_Founded DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Teams PRIMARY KEY CLUSTERED (team_id),
    CONSTRAINT FK_Teams_Captain FOREIGN KEY (captain_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_Teams_Name UNIQUE (team_name),
    CONSTRAINT CK_Teams_Rating CHECK (team_rating BETWEEN 1 AND 100)
);
GO

-- ============================================================================
-- 9. Team_Members (Many-to-Many persistent club rosters)
-- ============================================================================
CREATE TABLE dbo.Team_Members (
    membership_id INT          IDENTITY(1,1) NOT NULL,
    team_id       INT          NOT NULL,
    player_id     INT          NOT NULL,
    squad_role    VARCHAR(20)  NOT NULL,
    jersey_number TINYINT      NOT NULL,
    joined_at     DATETIME2(0) NOT NULL CONSTRAINT DF_TM_JoinedAt DEFAULT (SYSDATETIME()),
    is_active     BIT          NOT NULL CONSTRAINT DF_TM_IsActive DEFAULT (1),
    CONSTRAINT PK_Team_Members PRIMARY KEY CLUSTERED (membership_id),
    CONSTRAINT FK_TM_Teams FOREIGN KEY (team_id) REFERENCES dbo.Teams(team_id) ON DELETE NO ACTION,
    CONSTRAINT FK_TM_Players FOREIGN KEY (player_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_TM_TeamPlayer UNIQUE (team_id, player_id),
    CONSTRAINT CK_TM_Role CHECK (squad_role IN ('Captain', 'Starter', 'Substitute')),
    CONSTRAINT CK_TM_Jersey CHECK (jersey_number BETWEEN 1 AND 99)
);
GO

-- ============================================================================
-- 10. Tournaments (Structured amateur tournaments hosted at facilities)
-- ============================================================================
CREATE TABLE dbo.Tournaments (
    tournament_id   INT           IDENTITY(1,1) NOT NULL,
    facility_id     INT           NOT NULL,
    organizer_id    INT           NOT NULL,
    tournament_name NVARCHAR(120) NOT NULL,
    format_type     VARCHAR(25)   NOT NULL,
    match_format    VARCHAR(10)   NOT NULL,
    max_teams       TINYINT       NOT NULL,
    min_roster_size TINYINT       NOT NULL,
    max_roster_size TINYINT       NOT NULL,
    entry_fee       DECIMAL(10,2) NOT NULL CONSTRAINT DF_Tour_Fee DEFAULT (0.00),
    start_date      DATE          NOT NULL,
    end_date        DATE          NOT NULL,
    status          VARCHAR(25)   NOT NULL CONSTRAINT DF_Tour_Status DEFAULT ('Registration_Open'),
    CONSTRAINT PK_Tournaments PRIMARY KEY CLUSTERED (tournament_id),
    CONSTRAINT FK_Tour_Facilities FOREIGN KEY (facility_id) REFERENCES dbo.Facilities(facility_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Tour_Organizer FOREIGN KEY (organizer_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION,
    CONSTRAINT CK_Tour_FormatType CHECK (format_type IN ('Knockout', 'Group_Knockout')),
    CONSTRAINT CK_Tour_MatchFormat CHECK (match_format IN ('6v6', '7v7', '8v8')),
    CONSTRAINT CK_Tour_MaxTeams CHECK (max_teams IN (4, 8, 16, 32)),
    CONSTRAINT CK_Tour_RosterSizes CHECK (min_roster_size >= 6 AND max_roster_size <= 25 AND min_roster_size <= max_roster_size),
    CONSTRAINT CK_Tour_Fee CHECK (entry_fee >= 0),
    CONSTRAINT CK_Tour_Dates CHECK (end_date >= start_date),
    CONSTRAINT CK_Tour_Status CHECK (status IN ('Registration_Open', 'Ongoing', 'Completed', 'Cancelled'))
);
GO

-- ============================================================================
-- 11. Tournament_Registrations (Club tournament entries & live standings)
-- ============================================================================
CREATE TABLE dbo.Tournament_Registrations (
    registration_id     INT          IDENTITY(1,1) NOT NULL,
    tournament_id       INT          NOT NULL,
    team_id             INT          NOT NULL,
    group_code          CHAR(1)      NULL,
    registration_status VARCHAR(20)  NOT NULL CONSTRAINT DF_TR_Status DEFAULT ('Pending'),
    matches_played      TINYINT      NOT NULL CONSTRAINT DF_TR_MP DEFAULT (0),
    wins                TINYINT      NOT NULL CONSTRAINT DF_TR_W DEFAULT (0),
    draws               TINYINT      NOT NULL CONSTRAINT DF_TR_D DEFAULT (0),
    losses              TINYINT      NOT NULL CONSTRAINT DF_TR_L DEFAULT (0),
    goals_for           SMALLINT     NOT NULL CONSTRAINT DF_TR_GF DEFAULT (0),
    goals_against       SMALLINT     NOT NULL CONSTRAINT DF_TR_GA DEFAULT (0),
    goal_difference     SMALLINT     NOT NULL CONSTRAINT DF_TR_GD DEFAULT (0),
    total_points        SMALLINT     NOT NULL CONSTRAINT DF_TR_Pts DEFAULT (0),
    registered_at       DATETIME2(0) NOT NULL CONSTRAINT DF_TR_RegAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Tournament_Registrations PRIMARY KEY CLUSTERED (registration_id),
    CONSTRAINT FK_TR_Tournaments FOREIGN KEY (tournament_id) REFERENCES dbo.Tournaments(tournament_id) ON DELETE NO ACTION,
    CONSTRAINT FK_TR_Teams FOREIGN KEY (team_id) REFERENCES dbo.Teams(team_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_TR_TourTeam UNIQUE (tournament_id, team_id),
    CONSTRAINT CK_TR_GroupCode CHECK (group_code IS NULL OR group_code IN ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H')),
    CONSTRAINT CK_TR_Status CHECK (registration_status IN ('Pending', 'Approved', 'Eliminated', 'Champion', 'Withdrawn'))
);
GO

-- ============================================================================
-- 12. Matches (Match room state, tactical formations, tournament clubs & MVP)
-- ============================================================================
CREATE TABLE dbo.Matches (
    match_id         INT          IDENTITY(1,1) NOT NULL,
    reservation_id   INT          NOT NULL,
    tournament_id    INT          NULL,
    team_a_id        INT          NULL,
    team_b_id        INT          NULL,
    team_a_name      NVARCHAR(80) NOT NULL CONSTRAINT DF_Match_TeamA DEFAULT (N'Team A'),
    team_b_name      NVARCHAR(80) NOT NULL CONSTRAINT DF_Match_TeamB DEFAULT (N'Team B'),
    team_a_formation VARCHAR(15)  NOT NULL CONSTRAINT DF_Match_FormA DEFAULT ('2-3-1'),
    team_b_formation VARCHAR(15)  NOT NULL CONSTRAINT DF_Match_FormB DEFAULT ('2-3-1'),
    team_a_score     TINYINT      NULL,
    team_b_score     TINYINT      NULL,
    mvp_player_id    INT          NULL,
    match_status     VARCHAR(20)  NOT NULL CONSTRAINT DF_Match_Status DEFAULT ('Scheduled'),
    CONSTRAINT PK_Matches PRIMARY KEY CLUSTERED (match_id),
    CONSTRAINT UQ_Matches_Reservation UNIQUE (reservation_id),
    CONSTRAINT FK_Matches_Reservations FOREIGN KEY (reservation_id) REFERENCES dbo.Reservations(reservation_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Matches_Tournaments FOREIGN KEY (tournament_id) REFERENCES dbo.Tournaments(tournament_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Matches_TeamA FOREIGN KEY (team_a_id) REFERENCES dbo.Teams(team_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Matches_TeamB FOREIGN KEY (team_b_id) REFERENCES dbo.Teams(team_id) ON DELETE NO ACTION,
    CONSTRAINT FK_Matches_MvpPlayer FOREIGN KEY (mvp_player_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT CK_Matches_DistinctTeams CHECK (team_a_id IS NULL OR team_b_id IS NULL OR team_a_id <> team_b_id),
    CONSTRAINT CK_Matches_Status CHECK (match_status IN ('Scheduled', 'Ready', 'Completed', 'Cancelled'))
);
GO

-- ============================================================================
-- 13. Match_Rosters (Players per match, tactical slots, split-fees & attendance)
-- ============================================================================
CREATE TABLE dbo.Match_Rosters (
    roster_id          INT           IDENTITY(1,1) NOT NULL,
    match_id           INT           NOT NULL,
    player_id          INT           NOT NULL,
    team_side          CHAR(1)       NOT NULL,
    tactical_position  VARCHAR(15)   NOT NULL,
    is_captain         BIT           NOT NULL CONSTRAINT DF_MR_IsCaptain DEFAULT (0),
    recruitment_source VARCHAR(20)   NOT NULL,
    allocated_fee_share DECIMAL(10,2) NOT NULL CONSTRAINT DF_MR_Fee DEFAULT (0.00),
    payment_status     VARCHAR(20)   NOT NULL CONSTRAINT DF_MR_PayStatus DEFAULT ('Unpaid'),
    attendance_status  VARCHAR(15)   NOT NULL CONSTRAINT DF_MR_AttStatus DEFAULT ('Pending'),
    goals_scored       TINYINT       NOT NULL CONSTRAINT DF_MR_Goals DEFAULT (0),
    assists            TINYINT       NOT NULL CONSTRAINT DF_MR_Assists DEFAULT (0),
    CONSTRAINT PK_Match_Rosters PRIMARY KEY CLUSTERED (roster_id),
    CONSTRAINT FK_MR_Matches FOREIGN KEY (match_id) REFERENCES dbo.Matches(match_id) ON DELETE NO ACTION,
    CONSTRAINT FK_MR_Players FOREIGN KEY (player_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_MR_MatchPlayer UNIQUE (match_id, player_id),
    CONSTRAINT UQ_MR_SidePosition UNIQUE (match_id, team_side, tactical_position),
    CONSTRAINT CK_MR_Side CHECK (team_side IN ('A', 'B')),
    CONSTRAINT CK_MR_Source CHECK (recruitment_source IN ('Invited', 'Mercenary', 'Tournament')),
    CONSTRAINT CK_MR_FeeNonNeg CHECK (allocated_fee_share >= 0),
    CONSTRAINT CK_MR_PayStatus CHECK (payment_status IN ('Unpaid', 'Paid_Cash', 'Paid_Transfer', 'Exempt')),
    CONSTRAINT CK_MR_ExemptZeroFee CHECK (payment_status <> 'Exempt' OR allocated_fee_share = 0.00),
    CONSTRAINT CK_MR_AttStatus CHECK (attendance_status IN ('Pending', 'Present', 'Late', 'No-Show'))
);
GO

-- ============================================================================
-- 14. Mercenary_Listings (Open 'Missing Player' recruitment ads)
-- ============================================================================
CREATE TABLE dbo.Mercenary_Listings (
    listing_id               INT           IDENTITY(1,1) NOT NULL,
    match_id                 INT           NOT NULL,
    captain_id               INT           NOT NULL,
    needed_position          VARCHAR(10)   NOT NULL,
    target_team_side         CHAR(1)       NOT NULL,
    min_rating_required      TINYINT       NOT NULL CONSTRAINT DF_ML_MinRating DEFAULT (50),
    min_reliability_required TINYINT       NOT NULL CONSTRAINT DF_ML_MinRel DEFAULT (80),
    quota_needed             TINYINT       NOT NULL CONSTRAINT DF_ML_QuotaNeed DEFAULT (1),
    quota_filled             TINYINT       NOT NULL CONSTRAINT DF_ML_QuotaFill DEFAULT (0),
    is_free_for_mercenary    BIT           NOT NULL CONSTRAINT DF_ML_IsFree DEFAULT (0),
    description_note         NVARCHAR(250) NULL,
    status                   VARCHAR(15)   NOT NULL CONSTRAINT DF_ML_Status DEFAULT ('Open'),
    created_at               DATETIME2(0)  NOT NULL CONSTRAINT DF_ML_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Mercenary_Listings PRIMARY KEY CLUSTERED (listing_id),
    CONSTRAINT FK_ML_Matches FOREIGN KEY (match_id) REFERENCES dbo.Matches(match_id) ON DELETE NO ACTION,
    CONSTRAINT FK_ML_Captain FOREIGN KEY (captain_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT CK_ML_Pos CHECK (needed_position IN ('GK', 'DEF', 'MID', 'FWD')),
    CONSTRAINT CK_ML_Side CHECK (target_team_side IN ('A', 'B')),
    CONSTRAINT CK_ML_MinRating CHECK (min_rating_required BETWEEN 1 AND 100),
    CONSTRAINT CK_ML_MinRel CHECK (min_reliability_required BETWEEN 60 AND 100),
    CONSTRAINT CK_ML_Quota CHECK (quota_needed BETWEEN 1 AND 10 AND quota_filled <= quota_needed),
    CONSTRAINT CK_ML_Status CHECK (status IN ('Open', 'Filled', 'Cancelled', 'Expired'))
);
GO

-- ============================================================================
-- 15. Mercenary_Applications (Solo player applications & approval workflow)
-- ============================================================================
CREATE TABLE dbo.Mercenary_Applications (
    application_id   INT           IDENTITY(1,1) NOT NULL,
    listing_id       INT           NOT NULL,
    applicant_id     INT           NOT NULL,
    application_note NVARCHAR(250) NULL,
    status           VARCHAR(15)   NOT NULL CONSTRAINT DF_MA_Status DEFAULT ('Pending'),
    applied_at       DATETIME2(0)  NOT NULL CONSTRAINT DF_MA_AppliedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Mercenary_Applications PRIMARY KEY CLUSTERED (application_id),
    CONSTRAINT FK_MA_Listings FOREIGN KEY (listing_id) REFERENCES dbo.Mercenary_Listings(listing_id) ON DELETE NO ACTION,
    CONSTRAINT FK_MA_Applicant FOREIGN KEY (applicant_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT UQ_MA_ListingApplicant UNIQUE (listing_id, applicant_id),
    CONSTRAINT CK_MA_Status CHECK (status IN ('Pending', 'Accepted', 'Rejected'))
);
GO

-- ============================================================================
-- 16. Post_Match_Reviews (Peer skill ratings & single MVP vote per voter)
-- ============================================================================
CREATE TABLE dbo.Post_Match_Reviews (
    review_id         INT           IDENTITY(1,1) NOT NULL,
    match_id          INT           NOT NULL,
    reviewer_id       INT           NOT NULL,
    reviewed_id       INT           NOT NULL,
    skill_rating_vote TINYINT       NOT NULL,
    fair_play_vote    TINYINT       NOT NULL,
    is_mvp_vote       BIT           NOT NULL CONSTRAINT DF_PMR_IsMvp DEFAULT (0),
    comment           NVARCHAR(300) NULL,
    submitted_at      DATETIME2(0)  NOT NULL CONSTRAINT DF_PMR_SubmittedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Post_Match_Reviews PRIMARY KEY CLUSTERED (review_id),
    CONSTRAINT FK_PMR_Matches FOREIGN KEY (match_id) REFERENCES dbo.Matches(match_id) ON DELETE NO ACTION,
    CONSTRAINT FK_PMR_Reviewer FOREIGN KEY (reviewer_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT FK_PMR_Reviewed FOREIGN KEY (reviewed_id) REFERENCES dbo.Player_Profiles(player_id) ON DELETE NO ACTION,
    CONSTRAINT CK_PMR_NoSelfReview CHECK (reviewer_id <> reviewed_id),
    CONSTRAINT UQ_PMR_OncePerTeammate UNIQUE (match_id, reviewer_id, reviewed_id),
    CONSTRAINT CK_PMR_Ratings CHECK (skill_rating_vote BETWEEN 1 AND 100 AND fair_play_vote BETWEEN 1 AND 100)
);
GO

-- CON-09: At most one MVP vote per voter per match
CREATE UNIQUE NONCLUSTERED INDEX UX_Reviews_SingleMvpPerVoter
    ON dbo.Post_Match_Reviews(match_id, reviewer_id)
    WHERE is_mvp_vote = 1;
GO

-- ============================================================================
-- 17. Sql_Query_Logs (Phase 2 Mandatory Requirement: Executed SQL & Timestamp)
-- ============================================================================
CREATE TABLE dbo.Sql_Query_Logs (
    log_id                BIGINT         IDENTITY(1,1) NOT NULL,
    executed_by_user_id   INT            NULL,
    operation_code        VARCHAR(30)    NULL,
    sql_query_text        NVARCHAR(MAX)  NOT NULL,
    parameters_summary    NVARCHAR(1000) NULL,
    execution_duration_ms INT            NULL,
    executed_at           DATETIME2(3)   NOT NULL CONSTRAINT DF_SQL_ExecutedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Sql_Query_Logs PRIMARY KEY CLUSTERED (log_id),
    CONSTRAINT FK_SQL_Users FOREIGN KEY (executed_by_user_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION
);
GO

PRINT 'Script 01 completed: TurfManagementDB and all 17 tables created successfully.';
GO
