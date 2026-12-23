-- ============================================================================
-- Saha Merkezi v4.2 Migration:
-- 1. Unique Users.username column + safe deterministic backfill + UQ_Users_Username
-- 2. Bounded post-match OVR form calibration (-2 .. +2 max delta)
-- 3. Past date/time reservation prevention in sp_CreateAtomicReservation
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Add unique username column to dbo.Users if missing
IF COL_LENGTH('dbo.Users', 'username') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD username VARCHAR(40) NULL;
END
GO

-- Backfill any missing/empty usernames deterministically from full_name
DECLARE @uid INT, @fname NVARCHAR(120), @clean VARCHAR(40), @cand VARCHAR(40), @suffix INT;
DECLARE @i INT, @len INT, @ch CHAR(1);
DECLARE @lower NVARCHAR(120);

DECLARE cur_users CURSOR LOCAL FAST_FORWARD FOR
    SELECT user_id, full_name
    FROM dbo.Users
    WHERE username IS NULL OR LTRIM(RTRIM(username)) = ''
    ORDER BY user_id ASC;

OPEN cur_users;
FETCH NEXT FROM cur_users INTO @uid, @fname;

WHILE @@FETCH_STATUS = 0
BEGIN
    IF @uid = 1 AND NOT EXISTS (SELECT 1 FROM dbo.Users WHERE username = 'mertarda' AND user_id <> @uid)
    BEGIN
        SET @cand = 'mertarda';
    END
    ELSE
    BEGIN
        SET @lower = LOWER(ISNULL(@fname, N''));
        SET @lower = REPLACE(@lower, N'ğ', N'g');
        SET @lower = REPLACE(@lower, N'ü', N'u');
        SET @lower = REPLACE(@lower, N'ş', N's');
        SET @lower = REPLACE(@lower, N'ı', N'i');
        SET @lower = REPLACE(@lower, N'İ', N'i');
        SET @lower = REPLACE(@lower, N'ö', N'o');
        SET @lower = REPLACE(@lower, N'ç', N'c');

        SET @clean = '';
        SET @i = 1;
        SET @len = LEN(@lower);
        WHILE @i <= @len
        BEGIN
            SET @ch = CAST(SUBSTRING(@lower, @i, 1) AS CHAR(1));
            IF (@ch >= 'a' AND @ch <= 'z') OR (@ch >= '0' AND @ch <= '9') OR @ch = '_' OR @ch = '.'
            BEGIN
                SET @clean = @clean + @ch;
            END
            SET @i = @i + 1;
        END

        IF LEN(@clean) < 3
            SET @clean = 'oyuncu' + CAST(@uid AS VARCHAR(10));

        SET @clean = LEFT(@clean, 28);
        SET @cand = @clean;
        SET @suffix = 2;

        WHILE EXISTS (SELECT 1 FROM dbo.Users WHERE LOWER(username) = LOWER(@cand) AND user_id <> @uid)
        BEGIN
            SET @cand = LEFT(@clean, 24) + '_' + CAST(@suffix AS VARCHAR(10));
            SET @suffix = @suffix + 1;
        END
    END

    UPDATE dbo.Users SET username = @cand WHERE user_id = @uid;
    FETCH NEXT FROM cur_users INTO @uid, @fname;
END

CLOSE cur_users;
DEALLOCATE cur_users;
GO

-- Ensure NOT NULL + UNIQUE constraint
IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Users') AND name = 'username' AND is_nullable = 1
)
BEGIN
    ALTER TABLE dbo.Users ALTER COLUMN username VARCHAR(40) NOT NULL;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Users') AND name = 'UQ_Users_Username'
)
BEGIN
    ALTER TABLE dbo.Users ADD CONSTRAINT UQ_Users_Username UNIQUE (username);
END
GO

-- 2. Clamp OVR form calibration strictly between -2 and +2
CREATE OR ALTER PROCEDURE dbo.sp_RecalculatePlayerCalibration
    @player_id INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH PeerStats AS (
        SELECT
            pp.player_id,
            COUNT(pmr.review_id) AS review_count,
            AVG(CAST(pmr.skill_rating_vote AS FLOAT)) AS avg_vote
        FROM dbo.Player_Profiles pp
        LEFT JOIN dbo.Post_Match_Reviews pmr ON pmr.reviewed_id = pp.player_id
        WHERE (@player_id IS NULL OR pp.player_id = @player_id)
        GROUP BY pp.player_id
    ),
    Calc AS (
        SELECT
            pp.player_id,
            ps.review_count,
            self_base = (
                CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
                ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating
            ) / 6.0,
            base_rel = CASE
                WHEN 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END) < 0 THEN 0
                WHEN 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END) > 100 THEN 100
                ELSE 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END)
            END,
            gap = ISNULL(ps.avg_vote, 0.0) - (
                (CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
                 ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating) / 6.0
            ),
            w = CASE
                WHEN ps.review_count >= 4 THEN 0.22
                ELSE 0.12 + 0.025 * ps.review_count
            END
        FROM dbo.Player_Profiles pp
        INNER JOIN PeerStats ps ON ps.player_id = pp.player_id
    ),
    Bounded AS (
        SELECT
            player_id,
            self_base,
            base_rel,
            review_count,
            ovr_delta = CASE
                WHEN review_count = 0 THEN 0.0
                WHEN ROUND(w * gap, 0) < -2 THEN -2.0
                WHEN ROUND(w * gap, 0) > 2 THEN 2.0
                ELSE ROUND(w * gap, 0)
            END,
            rel_delta = CASE
                WHEN review_count = 0 THEN 0
                WHEN gap >= -3.0 THEN
                    CASE
                        WHEN 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT) > 3 THEN 3
                        WHEN 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT) < 1 THEN 1
                        ELSE 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT)
                    END
                WHEN gap < -5.0 THEN
                    CASE
                        WHEN CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT) < -8 THEN -8
                        WHEN CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT) > -1 THEN -1
                        ELSE CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT)
                    END
                ELSE 0
            END
        FROM Calc
    )
    UPDATE pp
    SET
        pp.overall_rating = CAST(
            CASE
                WHEN ROUND(b.self_base + b.ovr_delta, 0) < 1 THEN 1
                WHEN ROUND(b.self_base + b.ovr_delta, 0) > 99 THEN 99
                ELSE ROUND(b.self_base + b.ovr_delta, 0)
            END AS TINYINT
        ),
        pp.reliability_score = CAST(
            CASE
                WHEN b.base_rel + b.rel_delta < 0 THEN 0
                WHEN b.base_rel + b.rel_delta > 100 THEN 100
                ELSE b.base_rel + b.rel_delta
            END AS TINYINT
        )
    FROM dbo.Player_Profiles pp
    INNER JOIN Bounded b ON b.player_id = pp.player_id;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_PostMatchReviews_RatingAndMvp
ON dbo.Post_Match_Reviews
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) AND NOT EXISTS (SELECT 1 FROM deleted) RETURN;

    IF EXISTS (SELECT 1 FROM inserted)
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM inserted i
            INNER JOIN dbo.Matches m ON m.match_id = i.match_id
            LEFT JOIN dbo.Match_Rosters mr_revr
                ON mr_revr.match_id = i.match_id
               AND mr_revr.player_id = i.reviewer_id
               AND mr_revr.attendance_status IN ('Present', 'Late')
            LEFT JOIN dbo.Match_Rosters mr_revd
                ON mr_revd.match_id = i.match_id
               AND mr_revd.player_id = i.reviewed_id
               AND mr_revd.attendance_status IN ('Present', 'Late')
            WHERE m.match_status <> 'Completed'
               OR mr_revr.roster_id IS NULL
               OR mr_revd.roster_id IS NULL
        )
        BEGIN
            ROLLBACK TRANSACTION;
            THROW 50005, 'CON-05 Violation: Reviews require Completed match and Present/Late attendance for both reviewer and reviewed player.', 1;
        END
    END

    ;WITH AffectedPlayers AS (
        SELECT DISTINCT reviewed_id AS player_id FROM inserted
        UNION
        SELECT DISTINCT reviewed_id AS player_id FROM deleted
    ),
    PeerStats AS (
        SELECT
            ap.player_id,
            COUNT(pmr.review_id) AS review_count,
            AVG(CAST(pmr.skill_rating_vote AS FLOAT)) AS avg_vote
        FROM AffectedPlayers ap
        LEFT JOIN dbo.Post_Match_Reviews pmr ON pmr.reviewed_id = ap.player_id
        GROUP BY ap.player_id
    ),
    Calc AS (
        SELECT
            pp.player_id,
            ps.review_count,
            self_base = (
                CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
                ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating
            ) / 6.0,
            base_rel = CASE
                WHEN 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END) < 0 THEN 0
                WHEN 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END) > 100 THEN 100
                ELSE 100 - (15 * pp.no_show_count) + (2 * CASE WHEN pp.matches_played > 5 THEN 5 ELSE pp.matches_played END)
            END,
            gap = ISNULL(ps.avg_vote, 0.0) - (
                (CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
                 ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating) / 6.0
            ),
            w = CASE
                WHEN ps.review_count >= 4 THEN 0.22
                ELSE 0.12 + 0.025 * ps.review_count
            END
        FROM dbo.Player_Profiles pp
        INNER JOIN PeerStats ps ON ps.player_id = pp.player_id
    ),
    Bounded AS (
        SELECT
            player_id,
            self_base,
            base_rel,
            ovr_delta = CASE
                WHEN review_count = 0 THEN 0.0
                WHEN ROUND(w * gap, 0) < -2 THEN -2.0
                WHEN ROUND(w * gap, 0) > 2 THEN 2.0
                ELSE ROUND(w * gap, 0)
            END,
            rel_delta = CASE
                WHEN review_count = 0 THEN 0
                WHEN gap >= -3.0 THEN
                    CASE
                        WHEN 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT) > 3 THEN 3
                        WHEN 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT) < 1 THEN 1
                        ELSE 1 + CAST(FLOOR((gap + 3.0) / 6.0) AS INT)
                    END
                WHEN gap < -5.0 THEN
                    CASE
                        WHEN CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT) < -8 THEN -8
                        WHEN CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT) > -1 THEN -1
                        ELSE CAST(ROUND((gap + 5.0) * 0.35, 0) AS INT)
                    END
                ELSE 0
            END
        FROM Calc
    )
    UPDATE pp
    SET
        pp.overall_rating = CAST(
            CASE
                WHEN ROUND(b.self_base + b.ovr_delta, 0) < 1 THEN 1
                WHEN ROUND(b.self_base + b.ovr_delta, 0) > 99 THEN 99
                ELSE ROUND(b.self_base + b.ovr_delta, 0)
            END AS TINYINT
        ),
        pp.reliability_score = CAST(
            CASE
                WHEN b.base_rel + b.rel_delta < 0 THEN 0
                WHEN b.base_rel + b.rel_delta > 100 THEN 100
                ELSE b.base_rel + b.rel_delta
            END AS TINYINT
        )
    FROM dbo.Player_Profiles pp
    INNER JOIN Bounded b ON b.player_id = pp.player_id;

    ;WITH AffectedMatches AS (
        SELECT DISTINCT match_id FROM inserted
        UNION
        SELECT DISTINCT match_id FROM deleted
    ),
    MvpTallies AS (
        SELECT
            pmr.match_id,
            pmr.reviewed_id,
            COUNT(*) AS vote_count,
            AVG(CAST(pmr.skill_rating_vote AS FLOAT)) AS avg_skill,
            ROW_NUMBER() OVER (
                PARTITION BY pmr.match_id
                ORDER BY COUNT(*) DESC, AVG(CAST(pmr.skill_rating_vote AS FLOAT)) DESC, pmr.reviewed_id ASC
            ) AS rn
        FROM dbo.Post_Match_Reviews pmr
        INNER JOIN AffectedMatches am ON am.match_id = pmr.match_id
        WHERE pmr.is_mvp_vote = 1
        GROUP BY pmr.match_id, pmr.reviewed_id
    )
    UPDATE m
    SET m.mvp_player_id = mt.reviewed_id
    FROM dbo.Matches m
    INNER JOIN AffectedMatches am ON am.match_id = m.match_id
    LEFT JOIN MvpTallies mt ON mt.match_id = m.match_id AND mt.rn = 1;

    ;WITH AffectedMvpPlayers AS (
        SELECT DISTINCT reviewed_id AS player_id FROM inserted
        UNION
        SELECT DISTINCT reviewed_id AS player_id FROM deleted
        UNION
        SELECT DISTINCT m.mvp_player_id AS player_id
        FROM dbo.Matches m
        WHERE m.mvp_player_id IS NOT NULL
          AND m.match_id IN (SELECT match_id FROM inserted UNION SELECT match_id FROM deleted)
    )
    UPDATE pp
    SET pp.mvp_count = (
        SELECT COUNT(*)
        FROM dbo.Matches m
        WHERE m.mvp_player_id = pp.player_id
          AND m.match_status = 'Completed'
    )
    FROM dbo.Player_Profiles pp
    WHERE pp.player_id IN (SELECT player_id FROM AffectedMvpPlayers);
END;
GO

-- Re-calibrate existing player profiles under [-2, +2] bounds
EXEC dbo.sp_RecalculatePlayerCalibration @player_id = NULL;
GO

-- 3. Prevent booking past dates or passed start_time slots in sp_CreateAtomicReservation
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
    DECLARE @slot_start_time TIME(0);
    DECLARE @def_formation VARCHAR(15);
    DECLARE @init_slot VARCHAR(15);
    DECLARE @now_dt DATETIME2(0) = SYSDATETIME();

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT
            @base_price = p.base_hourly_price,
            @multiplier = pts.price_multiplier,
            @team_size = CAST(p.max_players / 2 AS TINYINT),
            @slot_start_time = pts.start_time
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

        IF @reservation_date < CAST(@now_dt AS DATE)
           OR (@reservation_date = CAST(@now_dt AS DATE) AND @slot_start_time <= CAST(@now_dt AS TIME(0)))
        BEGIN
            THROW 50025, N'Geçmiş tarih veya saate halı saha rezervasyonu yapılamaz.', 1;
        END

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
