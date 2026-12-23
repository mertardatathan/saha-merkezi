-- ============================================================================
-- CME 3201 / 3401 Database Management Systems - Term Project Phase 2
-- Script 03: Views (5) & Transactional Stored Procedures (4)
-- Enforces: OP-06..OP-11, OP-14, OP-15, OP-22, CON-01, CON-10, CON-11
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- VIEW 1: Available Pitch Slots & Dynamic Pricing Catalog (OP-06)
-- ============================================================================
CREATE OR ALTER VIEW dbo.vw_Available_Pitch_Slots AS
SELECT
    f.facility_id,
    f.facility_name,
    f.city,
    f.district,
    f.has_parking,
    f.has_showers,
    f.has_cafeteria,
    f.has_equipment_rental,
    f.has_camera_system,
    p.pitch_id,
    p.pitch_name,
    p.capacity_format,
    p.max_players,
    p.surface_type,
    p.is_indoor,
    p.base_hourly_price,
    pts.slot_id,
    pts.day_of_week,
    pts.start_time,
    pts.end_time,
    pts.is_prime_time,
    pts.price_multiplier,
    CAST(ROUND(p.base_hourly_price * pts.price_multiplier, 2) AS DECIMAL(10,2)) AS effective_slot_price
FROM dbo.Facilities f
INNER JOIN dbo.Pitches p ON p.facility_id = f.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id
WHERE f.is_verified = 1
  AND p.is_active = 1
  AND pts.is_active = 1;
GO

-- ============================================================================
-- VIEW 2: Match Tactical Balance & Split-Fee Summary (OP-09, OP-10, CON-10)
-- ============================================================================
CREATE OR ALTER VIEW dbo.vw_Match_Tactical_Balance AS
SELECT
    m.match_id,
    m.match_status,
    r.reservation_date,
    p.capacity_format,
    p.max_players,
    r.total_price,
    m.team_a_name,
    m.team_a_formation,
    m.team_b_name,
    m.team_b_formation,
    SUM(CASE WHEN mr.team_side = 'A' THEN 1 ELSE 0 END) AS team_a_count,
    SUM(CASE WHEN mr.team_side = 'B' THEN 1 ELSE 0 END) AS team_b_count,
    CAST(AVG(CASE WHEN mr.team_side = 'A' THEN CAST(pp.overall_rating AS DECIMAL(5,2)) END) AS DECIMAL(5,2)) AS team_a_avg_rating,
    CAST(AVG(CASE WHEN mr.team_side = 'B' THEN CAST(pp.overall_rating AS DECIMAL(5,2)) END) AS DECIMAL(5,2)) AS team_b_avg_rating,
    CAST(ISNULL(SUM(mr.allocated_fee_share), 0.00) AS DECIMAL(10,2)) AS allocated_fee_sum
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
LEFT JOIN dbo.Match_Rosters mr ON mr.match_id = m.match_id
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = mr.player_id
GROUP BY
    m.match_id, m.match_status, r.reservation_date, p.capacity_format, p.max_players,
    r.total_price, m.team_a_name, m.team_a_formation, m.team_b_name, m.team_b_formation;
GO

-- ============================================================================
-- VIEW 3: Open Mercenary Marketplace Feed (OP-12)
-- ============================================================================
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
  AND r.status IN ('Pending', 'Confirmed');
GO

-- ============================================================================
-- VIEW 4: Live Tournament Standings (OP-22)
-- ============================================================================
CREATE OR ALTER VIEW dbo.vw_Tournament_Live_Standings AS
SELECT
    t.tournament_id,
    t.tournament_name,
    t.match_format,
    tr.group_code,
    tm.team_id,
    tm.team_name,
    tm.abbreviation,
    tr.registration_status,
    tr.matches_played,
    tr.wins,
    tr.draws,
    tr.losses,
    tr.goals_for,
    tr.goals_against,
    tr.goal_difference,
    tr.total_points
FROM dbo.Tournament_Registrations tr
INNER JOIN dbo.Tournaments t ON t.tournament_id = tr.tournament_id
INNER JOIN dbo.Teams tm ON tm.team_id = tr.team_id
WHERE tr.registration_status IN ('Approved', 'Eliminated', 'Champion');
GO

-- ============================================================================
-- VIEW 5: Tournament Top Scorers Leaderboard (OP-22)
-- ============================================================================
CREATE OR ALTER VIEW dbo.vw_Tournament_Top_Scorers AS
SELECT
    m.tournament_id,
    t.tournament_name,
    mr.player_id,
    u.full_name AS player_name,
    pp.preferred_position,
    SUM(CAST(mr.goals_scored AS INT)) AS tournament_goals,
    SUM(CAST(mr.assists AS INT)) AS tournament_assists,
    COUNT(DISTINCT mr.match_id) AS matches_appeared
FROM dbo.Match_Rosters mr
INNER JOIN dbo.Matches m ON m.match_id = mr.match_id
INNER JOIN dbo.Tournaments t ON t.tournament_id = m.tournament_id
INNER JOIN dbo.Users u ON u.user_id = mr.player_id
INNER JOIN dbo.Player_Profiles pp ON pp.player_id = mr.player_id
WHERE m.tournament_id IS NOT NULL
  AND mr.attendance_status IN ('Present', 'Late')
GROUP BY m.tournament_id, t.tournament_name, mr.player_id, u.full_name, pp.preferred_position;
GO

-- ============================================================================
-- STORED PROCEDURE 1: Exact Split-Fee Recalculation (OP-11 & CON-10)
-- Divides total_price across non-exempt players; captain absorbs kurus delta.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_RecalculateMatchSplitFees
    @match_id INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @total_price DECIMAL(10,2);
    DECLARE @non_exempt_count INT;
    DECLARE @per_player_share DECIMAL(10,2);
    DECLARE @captain_roster_id INT;
    DECLARE @current_sum DECIMAL(10,2);
    DECLARE @remainder DECIMAL(10,2);

    SELECT @total_price = r.total_price
    FROM dbo.Matches m
    INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
    WHERE m.match_id = @match_id;

    IF @total_price IS NULL
        THROW 50010, 'Match or parent Reservation not found.', 1;

    -- Exempt players always pay 0.00 (CON-10)
    UPDATE dbo.Match_Rosters
    SET allocated_fee_share = 0.00
    WHERE match_id = @match_id AND payment_status = 'Exempt';

    SELECT @non_exempt_count = COUNT(*)
    FROM dbo.Match_Rosters
    WHERE match_id = @match_id AND payment_status <> 'Exempt';

    IF @non_exempt_count = 0 RETURN;

    SET @per_player_share = CAST(ROUND(@total_price / CAST(@non_exempt_count AS DECIMAL(10,4)), 2) AS DECIMAL(10,2));

    UPDATE dbo.Match_Rosters
    SET allocated_fee_share = @per_player_share
    WHERE match_id = @match_id AND payment_status <> 'Exempt';

    -- Absorb any kurus rounding remainder into the Match Captain's row (or first non-exempt row)
    SELECT TOP (1) @captain_roster_id = roster_id
    FROM dbo.Match_Rosters
    WHERE match_id = @match_id AND payment_status <> 'Exempt'
    ORDER BY is_captain DESC, roster_id ASC;

    SELECT @current_sum = ISNULL(SUM(allocated_fee_share), 0.00)
    FROM dbo.Match_Rosters
    WHERE match_id = @match_id AND payment_status <> 'Exempt';

    SET @remainder = @total_price - @current_sum;

    IF @remainder <> 0.00 AND @captain_roster_id IS NOT NULL
    BEGIN
        UPDATE dbo.Match_Rosters
        SET allocated_fee_share = allocated_fee_share + @remainder
        WHERE roster_id = @captain_roster_id;
    END
END;
GO

-- ============================================================================
-- STORED PROCEDURE 2: Atomic Pitch Slot Reservation (OP-07, CON-01, CON-11)
-- Uses pessimistic row-level locking WITH (UPDLOCK, HOLDLOCK)
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_CreateAtomicReservation
    @pitch_id         INT,
    @slot_id          INT,
    @organizer_id     INT,
    @reservation_date DATE,
    @reservation_type VARCHAR(25) = 'Single',
    @deposit_paid     DECIMAL(10,2) = 0.00,
    @team_a_name      NVARCHAR(80) = N'Team A',
    @team_b_name      NVARCHAR(80) = N'Team B',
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

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Validate pitch and slot match & are active
        SELECT
            @base_price = p.base_hourly_price,
            @multiplier = pts.price_multiplier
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

        -- CON-11: Pessimistic lock check on candidate slot/date under UPDLOCK, HOLDLOCK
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
            reservation_id, team_a_name, team_b_name, match_status
        )
        VALUES (
            @new_reservation_id, @team_a_name, @team_b_name, 'Scheduled'
        );
        SET @new_match_id = SCOPE_IDENTITY();

        IF @reservation_type <> 'Tournament_Fixture'
        BEGIN
            SELECT @pref_pos = preferred_position FROM dbo.Player_Profiles WHERE player_id = @organizer_id;

            INSERT INTO dbo.Match_Rosters (
                match_id, player_id, team_side, tactical_position,
                is_captain, recruitment_source, allocated_fee_share, payment_status
            )
            VALUES (
                @new_match_id, @organizer_id, 'A', CONCAT('A_', ISNULL(@pref_pos, 'MID'), '_CAP'),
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

-- ============================================================================
-- STORED PROCEDURE 3: Atomic Mercenary Approval & Re-Split (OP-14, CON-10, CON-11)
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_ApproveMercenaryApplicant
    @application_id    INT,
    @captain_id        INT,
    @tactical_position VARCHAR(15)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @listing_id INT;
    DECLARE @match_id INT;
    DECLARE @applicant_id INT;
    DECLARE @target_side CHAR(1);
    DECLARE @is_free BIT;
    DECLARE @quota_needed TINYINT;
    DECLARE @quota_filled TINYINT;
    DECLARE @listing_status VARCHAR(15);
    DECLARE @listing_captain_id INT;
    DECLARE @app_status VARCHAR(15);

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT
            @listing_id = ma.listing_id,
            @applicant_id = ma.applicant_id,
            @app_status = ma.status
        FROM dbo.Mercenary_Applications ma
        WHERE ma.application_id = @application_id;

        IF @listing_id IS NULL
            THROW 50012, 'Mercenary application not found.', 1;
        IF @app_status <> 'Pending'
            THROW 50013, 'Application is not in Pending status.', 1;

        -- CON-11: Lock Mercenary_Listings row with UPDLOCK, HOLDLOCK
        SELECT
            @match_id = ml.match_id,
            @listing_captain_id = ml.captain_id,
            @target_side = ml.target_team_side,
            @is_free = ml.is_free_for_mercenary,
            @quota_needed = ml.quota_needed,
            @quota_filled = ml.quota_filled,
            @listing_status = ml.status
        FROM dbo.Mercenary_Listings ml WITH (UPDLOCK, HOLDLOCK)
        WHERE ml.listing_id = @listing_id;

        IF @listing_captain_id <> @captain_id
            THROW 50014, 'Only the listing Match Captain can approve applicants.', 1;
        IF @listing_status <> 'Open' OR @quota_filled >= @quota_needed
            THROW 50015, 'Mercenary listing quota is already filled or closed.', 1;

        UPDATE dbo.Mercenary_Applications
        SET status = 'Accepted'
        WHERE application_id = @application_id;

        INSERT INTO dbo.Match_Rosters (
            match_id, player_id, team_side, tactical_position,
            is_captain, recruitment_source, allocated_fee_share, payment_status
        )
        VALUES (
            @match_id, @applicant_id, @target_side, @tactical_position,
            0, 'Mercenary', 0.00, CASE WHEN @is_free = 1 THEN 'Exempt' ELSE 'Unpaid' END
        );

        SET @quota_filled = @quota_filled + 1;

        UPDATE dbo.Mercenary_Listings
        SET
            quota_filled = @quota_filled,
            status = CASE WHEN @quota_filled >= quota_needed THEN 'Filled' ELSE 'Open' END
        WHERE listing_id = @listing_id;

        IF @quota_filled >= @quota_needed
        BEGIN
            UPDATE dbo.Mercenary_Applications
            SET status = 'Rejected'
            WHERE listing_id = @listing_id AND status = 'Pending' AND application_id <> @application_id;
        END

        -- Re-split pitch fee across all non-exempt players to satisfy CON-10
        EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @match_id;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- STORED PROCEDURE 4: Complete Match & Log Final Scores (OP-15 & OP-22)
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_CompleteMatchAndLogScores
    @match_id     INT,
    @team_a_score TINYINT,
    @team_b_score TINYINT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @res_id INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT @res_id = reservation_id FROM dbo.Matches WHERE match_id = @match_id;
        IF @res_id IS NULL
            THROW 50016, 'Match not found.', 1;

        UPDATE dbo.Matches
        SET
            team_a_score = @team_a_score,
            team_b_score = @team_b_score,
            match_status = 'Completed'
        WHERE match_id = @match_id;

        UPDATE dbo.Reservations
        SET status = 'Completed'
        WHERE reservation_id = @res_id;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

PRINT 'Script 03 completed: 5 views and 4 stored procedures created successfully.';
GO
