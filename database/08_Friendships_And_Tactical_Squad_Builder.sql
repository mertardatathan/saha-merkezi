-- ============================================================================
-- Saha Merkezi v3.4 — Friendships & Tactical Match Squad Builder Extensions
-- Strictly additive migration (preserves all existing users, facilities, matches)
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Create dbo.Friendships idempotently
IF OBJECT_ID('dbo.Friendships', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Friendships (
        friendship_id INT IDENTITY(1,1) NOT NULL,
        requester_id  INT NOT NULL,
        addressee_id  INT NOT NULL,
        status        VARCHAR(15) NOT NULL CONSTRAINT DF_Friendships_Status DEFAULT ('Pending'),
        created_at    DATETIME2(0) NOT NULL CONSTRAINT DF_Friendships_CreatedAt DEFAULT (SYSDATETIME()),
        responded_at  DATETIME2(0) NULL,
        user_low      AS (CASE WHEN requester_id < addressee_id THEN requester_id ELSE addressee_id END) PERSISTED,
        user_high     AS (CASE WHEN requester_id < addressee_id THEN addressee_id ELSE requester_id END) PERSISTED,
        CONSTRAINT PK_Friendships PRIMARY KEY CLUSTERED (friendship_id),
        CONSTRAINT FK_Friendships_Requester FOREIGN KEY (requester_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION,
        CONSTRAINT FK_Friendships_Addressee FOREIGN KEY (addressee_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION,
        CONSTRAINT UQ_Friendships_Pair UNIQUE (user_low, user_high),
        CONSTRAINT CK_Friendships_NotSelf CHECK (requester_id <> addressee_id),
        CONSTRAINT CK_Friendships_Status CHECK (status IN ('Pending', 'Accepted'))
    );
END
GO

-- 2. Extend dbo.Matches with custom team_size (5..11 per side)
IF COL_LENGTH('dbo.Matches', 'team_size') IS NULL
    ALTER TABLE dbo.Matches ADD team_size TINYINT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Matches_TeamSize')
    ALTER TABLE dbo.Matches ADD CONSTRAINT CK_Matches_TeamSize CHECK (team_size IS NULL OR team_size BETWEEN 5 AND 11);
GO

UPDATE m
SET m.team_size = CAST(p.max_players / 2 AS TINYINT)
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
WHERE m.team_size IS NULL;
GO

-- 3. Update vw_Match_Tactical_Balance to expose effective team_size, capacity_format, and organizer_id
CREATE OR ALTER VIEW dbo.vw_Match_Tactical_Balance AS
SELECT
    m.match_id,
    m.match_status,
    r.reservation_date,
    CONCAT(ISNULL(m.team_size, CAST(p.max_players / 2 AS TINYINT)), 'v', ISNULL(m.team_size, CAST(p.max_players / 2 AS TINYINT))) AS capacity_format,
    CAST(ISNULL(CAST(m.team_size AS INT) * 2, CAST(p.max_players AS INT)) AS TINYINT) AS max_players,
    r.total_price,
    m.team_a_name,
    m.team_a_formation,
    m.team_b_name,
    m.team_b_formation,
    SUM(CASE WHEN mr.team_side = 'A' THEN 1 ELSE 0 END) AS team_a_count,
    SUM(CASE WHEN mr.team_side = 'B' THEN 1 ELSE 0 END) AS team_b_count,
    CAST(AVG(CASE WHEN mr.team_side = 'A' THEN CAST(pp.overall_rating AS DECIMAL(5,2)) END) AS DECIMAL(5,2)) AS team_a_avg_rating,
    CAST(AVG(CASE WHEN mr.team_side = 'B' THEN CAST(pp.overall_rating AS DECIMAL(5,2)) END) AS DECIMAL(5,2)) AS team_b_avg_rating,
    CAST(ISNULL(SUM(mr.allocated_fee_share), 0.00) AS DECIMAL(10,2)) AS allocated_fee_sum,
    ISNULL(m.team_size, CAST(p.max_players / 2 AS TINYINT)) AS team_size,
    r.organizer_id
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
LEFT JOIN dbo.Match_Rosters mr ON mr.match_id = m.match_id
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = mr.player_id
GROUP BY
    m.match_id, m.match_status, r.reservation_date, m.team_size, p.capacity_format, p.max_players,
    r.total_price, r.organizer_id, m.team_a_name, m.team_a_formation, m.team_b_name, m.team_b_formation;
GO

-- 4. Update CON-03 trigger so organizer-selected team_size * 2 sets capacity ceiling
CREATE OR ALTER TRIGGER dbo.trg_MatchRosters_CapacityAndOverlap
ON dbo.Match_Rosters
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    IF EXISTS (
        SELECT 1
        FROM (SELECT DISTINCT match_id FROM inserted) AS affected
        INNER JOIN dbo.Matches m ON m.match_id = affected.match_id
        INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
        INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
        CROSS APPLY (
            SELECT COUNT(*) AS current_count
            FROM dbo.Match_Rosters mr
            WHERE mr.match_id = affected.match_id
        ) AS cnt
        WHERE cnt.current_count > ISNULL(CAST(m.team_size AS INT) * 2, CAST(p.max_players AS INT))
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50003, 'CON-03 Violation: Match roster exceeds selected match team size capacity.', 1;
    END

    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.Matches m1 ON m1.match_id = i.match_id
        INNER JOIN dbo.Reservations r1 ON r1.reservation_id = m1.reservation_id
        INNER JOIN dbo.Pitch_Time_Slots s1 ON s1.slot_id = r1.slot_id
        INNER JOIN dbo.Match_Rosters mr2 ON mr2.player_id = i.player_id AND mr2.match_id <> i.match_id
        INNER JOIN dbo.Matches m2 ON m2.match_id = mr2.match_id
        INNER JOIN dbo.Reservations r2 ON r2.reservation_id = m2.reservation_id
        INNER JOIN dbo.Pitch_Time_Slots s2 ON s2.slot_id = r2.slot_id
        WHERE m1.match_status IN ('Scheduled', 'Ready')
          AND m2.match_status IN ('Scheduled', 'Ready')
          AND r1.status IN ('Pending', 'Confirmed')
          AND r2.status IN ('Pending', 'Confirmed')
          AND r1.reservation_date = r2.reservation_date
          AND DATEDIFF(MINUTE, '00:00:00', s1.start_time) <
              CASE WHEN DATEDIFF(MINUTE, '00:00:00', s2.end_time) <= DATEDIFF(MINUTE, '00:00:00', s2.start_time)
                   THEN 1440 ELSE DATEDIFF(MINUTE, '00:00:00', s2.end_time) END
          AND DATEDIFF(MINUTE, '00:00:00', s2.start_time) <
              CASE WHEN DATEDIFF(MINUTE, '00:00:00', s1.end_time) <= DATEDIFF(MINUTE, '00:00:00', s1.start_time)
                   THEN 1440 ELSE DATEDIFF(MINUTE, '00:00:00', s1.end_time) END
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50004, 'CON-04 Violation: Player already has an overlapping active match on this date and time slot.', 1;
    END
END;
GO

-- 5. Update sp_CreateAtomicReservation to populate team_size, default formations, and clean organizer slot key
CREATE OR ALTER PROCEDURE dbo.sp_CreateAtomicReservation
    @pitch_id         INT,
    @slot_id          INT,
    @organizer_id     INT,
    @reservation_date DATE,
    @reservation_type VARCHAR(25) = 'Single',
    @deposit_paid     DECIMAL(10,2) = 0.00,
    @team_a_name      NVARCHAR(80) = N'Ev Sahibi',
    @team_b_name      NVARCHAR(80) = N'Deplasman',
    @new_reservation_id INT OUTPUT,
    @new_match_id       INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @base_price DECIMAL(10,2);
    DECLARE @multiplier DECIMAL(4,2);
    DECLARE @total_price DECIMAL(10,2);
    DECLARE @pref_pos VARCHAR(10);
    DECLARE @team_size TINYINT;
    DECLARE @def_formation VARCHAR(15);
    DECLARE @init_slot VARCHAR(15);

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT
            @base_price = p.base_hourly_price,
            @multiplier = pts.price_multiplier,
            @team_size = CAST(p.max_players / 2 AS TINYINT)
        FROM dbo.Pitches p
        INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
        INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id
        WHERE p.pitch_id = @pitch_id
          AND pts.slot_id = @slot_id
          AND f.is_verified = 1
          AND p.is_active = 1
          AND pts.is_active = 1;

        IF @base_price IS NULL
            THROW 50011, 'Invalid or inactive pitch/slot combination.', 1;

        SET @total_price = CAST(ROUND(@base_price * @multiplier, 2) AS DECIMAL(10,2));
        SET @def_formation = CASE @team_size WHEN 5 THEN '1-2-1' WHEN 6 THEN '2-2-1' WHEN 8 THEN '3-3-1' ELSE '2-3-1' END;

        IF EXISTS (
            SELECT 1
            FROM dbo.Reservations WITH (UPDLOCK, HOLDLOCK)
            WHERE pitch_id = @pitch_id
              AND reservation_date = @reservation_date
              AND slot_id = @slot_id
              AND status IN ('Pending', 'Confirmed')
        )
        BEGIN
            THROW 50001, 'CON-01 Violation: Target pitch slot is already reserved for this date.', 1;
        END

        INSERT INTO dbo.Reservations (
            pitch_id, slot_id, organizer_id, reservation_date,
            total_price, deposit_paid, reservation_type, status
        )
        VALUES (
            @pitch_id, @slot_id, @organizer_id, @reservation_date,
            @total_price, @deposit_paid, @reservation_type, 'Confirmed'
        );
        SET @new_reservation_id = SCOPE_IDENTITY();

        INSERT INTO dbo.Matches (
            reservation_id, team_a_name, team_b_name, team_a_formation, team_b_formation, team_size, match_status
        )
        VALUES (
            @new_reservation_id, @team_a_name, @team_b_name, @def_formation, @def_formation, @team_size, 'Scheduled'
        );
        SET @new_match_id = SCOPE_IDENTITY();

        IF @reservation_type <> 'Tournament_Fixture'
        BEGIN
            SELECT @pref_pos = preferred_position FROM dbo.Player_Profiles WHERE player_id = @organizer_id;
            SET @init_slot = CASE ISNULL(@pref_pos, 'MID')
                WHEN 'GK' THEN 'A_GK'
                WHEN 'DEF' THEN 'A_DEF1'
                WHEN 'FWD' THEN 'A_FWD1'
                ELSE 'A_MID1'
            END;

            INSERT INTO dbo.Match_Rosters (
                match_id, player_id, team_side, tactical_position,
                is_captain, recruitment_source, allocated_fee_share, payment_status
            )
            VALUES (
                @new_match_id, @organizer_id, 'A', @init_slot,
                1, 'Invited', @total_price, 'Unpaid'
            );

            EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @new_match_id;
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
