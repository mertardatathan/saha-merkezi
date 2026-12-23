-- ============================================================================
-- Saha Merkezi v4.8 Migration:
-- 1. dbo.Matches.invite_code (unique shareable invite token per match)
-- 2. dbo.Match_Squad_Pool (player pool for invited match participants)
-- 3. Expire past mercenary listings & filter them in vw_Open_Mercenary_Marketplace
-- 4. Dedicated Facility_Owner account (benchcafe_sahibi) owning Bench Cafe Halısaha
-- ============================================================================
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Shareable invite_code column on dbo.Matches
IF COL_LENGTH('dbo.Matches', 'invite_code') IS NULL
BEGIN
    ALTER TABLE dbo.Matches ADD invite_code VARCHAR(24) NULL;
END
GO

UPDATE dbo.Matches
SET invite_code = LOWER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 12))
WHERE invite_code IS NULL OR LTRIM(RTRIM(invite_code)) = '';
GO

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Matches') AND name = 'invite_code' AND is_nullable = 1
)
BEGIN
    ALTER TABLE dbo.Matches ALTER COLUMN invite_code VARCHAR(24) NOT NULL;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Matches') AND name = 'DF_Matches_InviteCode'
)
BEGIN
    ALTER TABLE dbo.Matches
    ADD CONSTRAINT DF_Matches_InviteCode
        DEFAULT (LOWER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 12))) FOR invite_code;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Matches') AND name = 'UQ_Matches_InviteCode'
)
BEGIN
    ALTER TABLE dbo.Matches
    ADD CONSTRAINT UQ_Matches_InviteCode UNIQUE (invite_code);
END
GO

-- 2. Match_Squad_Pool table
IF OBJECT_ID('dbo.Match_Squad_Pool', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Match_Squad_Pool (
        pool_id   INT IDENTITY(1,1) CONSTRAINT PK_MatchSquadPool PRIMARY KEY,
        match_id  INT NOT NULL CONSTRAINT FK_MSP_Match FOREIGN KEY REFERENCES dbo.Matches(match_id),
        player_id INT NOT NULL CONSTRAINT FK_MSP_Player FOREIGN KEY REFERENCES dbo.Player_Profiles(player_id),
        joined_at DATETIME2(0) NOT NULL CONSTRAINT DF_MSP_JoinedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT UQ_MSP_MatchPlayer UNIQUE (match_id, player_id)
    );
END
GO

-- 3. Expire any past open mercenary listings and prevent past matches in marketplace view
UPDATE ml
SET ml.status = 'Expired'
FROM dbo.Mercenary_Listings ml
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
WHERE ml.status = 'Open'
  AND (
      m.match_status NOT IN ('Scheduled', 'Ready')
      OR r.status NOT IN ('Pending', 'Confirmed')
      OR r.reservation_date < CAST(SYSDATETIME() AS DATE)
      OR (r.reservation_date = CAST(SYSDATETIME() AS DATE) AND pts.start_time <= CAST(SYSDATETIME() AS TIME(0)))
  );
GO

CREATE OR ALTER VIEW dbo.vw_Open_Mercenary_Marketplace AS
SELECT
    ml.listing_id,
    ml.match_id,
    ml.needed_position,
    ml.target_team_side,
    ml.min_rating_required,
    ml.min_reliability_required,
    ml.quota_needed,
    ml.quota_filled,
    (ml.quota_needed - ml.quota_filled) AS remaining_slots,
    ml.is_free_for_mercenary,
    ml.description_note,
    ml.status AS listing_status,
    u.full_name AS captain_name,
    f.facility_name,
    f.district,
    p.pitch_name,
    p.capacity_format,
    r.reservation_date,
    pts.start_time,
    pts.end_time,
    r.total_price
FROM dbo.Mercenary_Listings ml
INNER JOIN dbo.Users u ON u.user_id = ml.captain_id
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
WHERE ml.status = 'Open'
  AND ml.quota_filled < ml.quota_needed
  AND r.status IN ('Pending', 'Confirmed')
  AND m.match_status IN ('Scheduled', 'Ready')
  AND (
      r.reservation_date > CAST(SYSDATETIME() AS DATE)
      OR (r.reservation_date = CAST(SYSDATETIME() AS DATE) AND pts.start_time > CAST(SYSDATETIME() AS TIME(0)))
  );
GO

-- 4. Dedicated Facility_Owner account (Bench Cafe Halisaha, facility_id = 1)
-- Plaintext password is NOT stored in this file.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @ownerId INT = (
    SELECT TOP (1) user_id
    FROM dbo.Users
    WHERE LOWER(username) = 'benchcafe_sahibi'
       OR LOWER(email) = 'owner.benchcafe@example.com'
    ORDER BY user_id ASC
);

IF @ownerId IS NULL
BEGIN
    INSERT INTO dbo.Users
        (full_name, username, email, phone_number, password_hash, role, is_active, is_email_verified)
    VALUES
        (
            N'Bench Cafe Tesis Yönetimi',
            'benchcafe_sahibi',
            'owner.benchcafe@example.com',
            '+905000000002',
            'PBKDF2$PLACEHOLDER_SET_VIA_APP_OR_HASHER',
            'Facility_Owner',
            1,
            1
        );

    SET @ownerId = CAST(SCOPE_IDENTITY() AS INT);
END
ELSE
BEGIN
    UPDATE dbo.Users
    SET full_name = N'Bench Cafe Tesis Yönetimi',
        username = 'benchcafe_sahibi',
        email = 'owner.benchcafe@example.com',
        phone_number = '+905000000002',
        password_hash = 'PBKDF2$PLACEHOLDER_SET_VIA_APP_OR_HASHER',
        role = 'Facility_Owner',
        is_active = 1,
        is_email_verified = 1
    WHERE user_id = @ownerId;
END

UPDATE dbo.Facilities
SET owner_id = @ownerId
WHERE facility_id = 1;

COMMIT TRANSACTION;
GO
