-- ============================================================================
-- CME 3401 Database Management Systems - Term Project Phase 3
-- Script 17: Tests of the final schema (run after script 16)
-- Every test creates its own rows inside a transaction and rolls them back, so
-- no test data is left behind. The last result set lists PASS / FAIL per test.
-- ============================================================================
USE [TurfManagementDB];
GO
SET NOCOUNT ON;
SET XACT_ABORT OFF;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- A table variable keeps its rows after ROLLBACK
DECLARE @R TABLE (
    test_id CHAR(2), test_case NVARCHAR(120), expected NVARCHAR(100),
    actual NVARCHAR(400), status AS (CASE WHEN ok = 1 THEN 'PASS' ELSE 'FAIL' END), ok BIT
);
DECLARE @fac INT = (SELECT MIN(facility_id) FROM dbo.Facilities WHERE is_verified = 1);
DECLARE @day DATE = DATEADD(DAY, 30, CAST(SYSDATETIME() AS DATE));
DECLARE @u1 INT, @u2 INT, @u3 INT, @p1 INT, @p2 INT, @s2 INT, @team INT,
        @res INT, @mat INT, @lst INT, @log BIGINT, @a INT, @b INT, @c INT;

-- ----------------------------------------------------------------------------
-- Part 1: CRUD, cascading and waitlist tests
-- ----------------------------------------------------------------------------
BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO dbo.Users (full_name, username, email, phone_number, password_hash, role)
    VALUES (N'Test Captain', 'zz_test_1', 'zz1@test.local', 'zz-test-1', 'x', 'Player');
    SET @u1 = SCOPE_IDENTITY();
    INSERT INTO dbo.Users (full_name, username, email, phone_number, password_hash, role)
    VALUES (N'Test Player', 'zz_test_2', 'zz2@test.local', 'zz-test-2', 'x', 'Player');
    SET @u2 = SCOPE_IDENTITY();
    INSERT INTO dbo.Users (full_name, username, email, phone_number, password_hash, role)
    VALUES (N'Test Auditor', 'zz_test_3', 'zz3@test.local', 'zz-test-3', 'x', 'Player');
    SET @u3 = SCOPE_IDENTITY();
    INSERT INTO dbo.Player_Profiles (player_id, preferred_position, preferred_foot, district)
    VALUES (@u1, 'MID', 'Right', N'Buca'), (@u2, 'GK', 'Right', N'Buca');

    INSERT INTO dbo.Pitches (facility_id, pitch_name, capacity_format, max_players, base_hourly_price)
    VALUES (@fac, N'ZZ Test Pitch 1', '7v7', 14, 1000.00);
    SET @p1 = SCOPE_IDENTITY();
    INSERT INTO dbo.Pitch_Time_Slots (pitch_id, day_of_week, start_time, end_time)
    VALUES (@p1, 1, '20:00', '21:00'), (@p1, 1, '21:00', '22:00');

    INSERT INTO dbo.Pitches (facility_id, pitch_name, capacity_format, max_players, base_hourly_price)
    VALUES (@fac, N'ZZ Test Pitch 2', '7v7', 14, 1000.00);
    SET @p2 = SCOPE_IDENTITY();
    INSERT INTO dbo.Pitch_Time_Slots (pitch_id, day_of_week, start_time, end_time)
    VALUES (@p2, 1, '20:00', '21:00');
    SET @s2 = SCOPE_IDENTITY();

    INSERT INTO dbo.Reservations (pitch_id, slot_id, organizer_id, reservation_date, total_price, reservation_type, status)
    VALUES (@p2, @s2, @u1, @day, 1000.00, 'Single', 'Confirmed');
    SET @res = SCOPE_IDENTITY();
    INSERT INTO dbo.Matches (reservation_id, team_a_name, team_b_name, match_status)
    VALUES (@res, N'ZZ A', N'ZZ B', 'Scheduled');
    SET @mat = SCOPE_IDENTITY();
    INSERT INTO dbo.Match_Rosters (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
    VALUES (@mat, @u1, 'A', 'A_MID1', 1, 'Invited', 1000.00, 'Unpaid');

    -- K1 Create
    INSERT INTO dbo.Mercenary_Listings (match_id, captain_id, needed_position, target_team_side, min_rating_required, min_reliability_required)
    VALUES (@mat, @u1, 'GK', 'B', 50, 80);
    SET @a = @@ROWCOUNT;
    SET @lst = SCOPE_IDENTITY();
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('K1', N'INSERT a missing-player listing', N'1 row inserted', CONCAT(@a, N' row(s) inserted'), IIF(@a = 1, 1, 0));

    -- K2 Read
    SELECT @a = COUNT(*) FROM dbo.vw_Open_Mercenary_Marketplace WHERE listing_id = @lst;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('K2', N'SELECT it from vw_Open_Mercenary_Marketplace', N'1 row returned', CONCAT(@a, N' row(s) returned'), IIF(@a = 1, 1, 0));

    -- K3 Update
    UPDATE dbo.Match_Rosters SET payment_status = 'Paid_Cash' WHERE match_id = @mat AND player_id = @u1;
    SELECT @a = COUNT(*) FROM dbo.Match_Rosters WHERE match_id = @mat AND player_id = @u1 AND payment_status = 'Paid_Cash';
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('K3', N'UPDATE payment status to Paid_Cash', N'1 row has the new status', CONCAT(@a, N' row(s) with Paid_Cash'), IIF(@a = 1, 1, 0));

    -- K4 Delete
    INSERT INTO dbo.Friendships (requester_id, addressee_id, status) VALUES (@u1, @u2, 'Accepted');
    DELETE FROM dbo.Friendships WHERE requester_id = @u1 AND addressee_id = @u2;
    SET @a = @@ROWCOUNT;
    SELECT @b = COUNT(*) FROM dbo.Friendships WHERE requester_id = @u1;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('K4', N'DELETE a friendship', N'1 row deleted, 0 left', CONCAT(@a, N' deleted, ', @b, N' left'), IIF(@a = 1 AND @b = 0, 1, 0));

    -- C1 Pitches -> Pitch_Time_Slots CASCADE
    SELECT @a = COUNT(*) FROM dbo.Pitch_Time_Slots WHERE pitch_id = @p1;
    DELETE FROM dbo.Pitches WHERE pitch_id = @p1;
    SELECT @b = COUNT(*) FROM dbo.Pitch_Time_Slots WHERE pitch_id = @p1;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('C1', N'Delete a pitch with 2 hourly slots', N'Slots 2 -> 0', CONCAT(N'Slots ', @a, N' -> ', @b), IIF(@a = 2 AND @b = 0, 1, 0));

    -- C2 Teams -> Team_Members CASCADE, players stay
    INSERT INTO dbo.Teams (captain_id, team_name, abbreviation, primary_jersey_color, home_district)
    VALUES (@u1, N'ZZ Test Club', 'ZZT', 'Navy', N'Buca');
    SET @team = SCOPE_IDENTITY();
    INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number)
    VALUES (@team, @u1, 'Captain', 10), (@team, @u2, 'Starter', 1);
    SELECT @a = COUNT(*) FROM dbo.Team_Members WHERE team_id = @team;
    DELETE FROM dbo.Teams WHERE team_id = @team;
    SELECT @b = COUNT(*) FROM dbo.Team_Members WHERE team_id = @team;
    SELECT @c = COUNT(*) FROM dbo.Player_Profiles WHERE player_id IN (@u1, @u2);
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('C2', N'Delete a club with 2 members', N'Members 2 -> 0, players still 2', CONCAT(N'Members ', @a, N' -> ', @b, N', players ', @c), IIF(@a = 2 AND @b = 0 AND @c = 2, 1, 0));

    -- C3 Mercenary_Listings -> Mercenary_Applications CASCADE
    INSERT INTO dbo.Mercenary_Applications (listing_id, applicant_id) VALUES (@lst, @u2);
    SELECT @a = COUNT(*) FROM dbo.Mercenary_Applications WHERE listing_id = @lst;
    DELETE FROM dbo.Mercenary_Listings WHERE listing_id = @lst;
    SELECT @b = COUNT(*) FROM dbo.Mercenary_Applications WHERE listing_id = @lst;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('C3', N'Delete a listing with 1 application', N'Applications 1 -> 0', CONCAT(N'Applications ', @a, N' -> ', @b), IIF(@a = 1 AND @b = 0, 1, 0));

    -- C4 Matches -> Match_Squad_Pool CASCADE (roster rows are removed first: NO ACTION)
    INSERT INTO dbo.Match_Squad_Pool (match_id, player_id) VALUES (@mat, @u2);
    SELECT @a = COUNT(*) FROM dbo.Match_Squad_Pool WHERE match_id = @mat;
    DELETE FROM dbo.Match_Rosters WHERE match_id = @mat;
    DELETE FROM dbo.Matches WHERE match_id = @mat;
    SELECT @b = COUNT(*) FROM dbo.Match_Squad_Pool WHERE match_id = @mat;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('C4', N'Delete a match with 1 pool entry', N'Pool entries 1 -> 0', CONCAT(N'Pool entries ', @a, N' -> ', @b), IIF(@a = 1 AND @b = 0, 1, 0));

    -- C5 Users -> Sql_Query_Logs SET NULL
    INSERT INTO dbo.Sql_Query_Logs (executed_by_user_id, operation_code, sql_query_text) VALUES (@u3, 'TEST', N'SELECT 1;');
    SET @log = SCOPE_IDENTITY();
    DELETE FROM dbo.Users WHERE user_id = @u3;
    SELECT @a = COUNT(*), @b = COUNT(executed_by_user_id) FROM dbo.Sql_Query_Logs WHERE log_id = @log;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('C5', N'Delete a user who has 1 log record', N'Record stays, user is NULL', CONCAT(@a, N' record, ', IIF(@b = 0, N'user is NULL', N'user still set')), IIF(@a = 1 AND @b = 0, 1, 0));

    -- C6 NO ACTION still protects a pitch that has reservations
    BEGIN TRY
        DELETE FROM dbo.Pitches WHERE pitch_id = @p2;
        INSERT INTO @R (test_id, test_case, expected, actual, ok)
        VALUES ('C6', N'Delete a pitch that has a reservation', N'Rejected (error 547)', N'Deleted', 0);
    END TRY
    BEGIN CATCH
        INSERT INTO @R (test_id, test_case, expected, actual, ok)
        VALUES ('C6', N'Delete a pitch that has a reservation', N'Rejected (error 547)', CONCAT(N'Error ', ERROR_NUMBER()), IIF(ERROR_NUMBER() = 547, 1, 0));
    END CATCH;

    -- F1 Cancellation promotes the first captain on the waitlist
    INSERT INTO dbo.Waitlist_Entries (pitch_id, slot_id, target_date, captain_id, queue_position)
    VALUES (@p2, @s2, @day, @u2, 1), (@p2, @s2, @day, @u1, 2);
    UPDATE dbo.Reservations SET status = 'Cancelled' WHERE reservation_id = @res;
    SELECT @a = SUM(IIF(queue_position = 1 AND status = 'Notified', 1, 0)),
           @b = SUM(IIF(queue_position = 2 AND status = 'Waiting', 1, 0))
    FROM dbo.Waitlist_Entries WHERE pitch_id = @p2;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('F1', N'Cancel a booking with 2 captains waiting', N'First Notified, second Waiting', CONCAT(N'Notified: ', @a, N', still waiting: ', @b), IIF(@a = 1 AND @b = 1, 1, 0));

    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('X1', N'Part 1 stopped early', N'No error', LEFT(ERROR_MESSAGE(), 400), 0);
END CATCH;

-- ----------------------------------------------------------------------------
-- Part 2: double booking and past booking (final sp_CreateAtomicReservation)
-- ----------------------------------------------------------------------------
SET @a = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.Users (full_name, username, email, phone_number, password_hash, role)
    VALUES (N'Test Captain', 'zz_test_1', 'zz1@test.local', 'zz-test-1', 'x', 'Player');
    SET @u1 = SCOPE_IDENTITY();
    INSERT INTO dbo.Player_Profiles (player_id, preferred_position, preferred_foot, district) VALUES (@u1, 'MID', 'Right', N'Buca');
    INSERT INTO dbo.Pitches (facility_id, pitch_name, capacity_format, max_players, base_hourly_price)
    VALUES (@fac, N'ZZ Test Pitch 2', '7v7', 14, 1000.00);
    SET @p2 = SCOPE_IDENTITY();
    INSERT INTO dbo.Pitch_Time_Slots (pitch_id, day_of_week, start_time, end_time) VALUES (@p2, 1, '20:00', '21:00');
    SET @s2 = SCOPE_IDENTITY();

    EXEC dbo.sp_CreateAtomicReservation @pitch_id = @p2, @slot_id = @s2, @organizer_id = @u1,
         @reservation_date = @day, @new_reservation_id = @res OUTPUT, @new_match_id = @mat OUTPUT;
    SET @a = IIF(@res IS NOT NULL AND @mat IS NOT NULL, 1, 0);
    EXEC dbo.sp_CreateAtomicReservation @pitch_id = @p2, @slot_id = @s2, @organizer_id = @u1,
         @reservation_date = @day, @new_reservation_id = @res OUTPUT, @new_match_id = @mat OUTPUT;
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('F2', N'Book the same slot twice', N'First accepted, second rejected (50001)', N'Both accepted', 0);
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('F2', N'Book the same slot twice', N'First accepted, second rejected (50001)',
            CONCAT(IIF(@a = 1, N'First accepted, ', N'First failed, '), N'error ', ERROR_NUMBER()),
            IIF(@a = 1 AND ERROR_NUMBER() = 50001, 1, 0));
END CATCH;

BEGIN TRY
    SELECT TOP (1) @p2 = pts.pitch_id, @s2 = pts.slot_id
    FROM dbo.Pitch_Time_Slots pts
    INNER JOIN dbo.Pitches p ON p.pitch_id = pts.pitch_id AND p.is_active = 1
    INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id AND f.is_verified = 1
    WHERE pts.is_active = 1 ORDER BY pts.slot_id;
    SET @u1 = (SELECT MIN(player_id) FROM dbo.Player_Profiles);
    SET @day = DATEADD(DAY, -1, CAST(SYSDATETIME() AS DATE));
    BEGIN TRANSACTION;
    EXEC dbo.sp_CreateAtomicReservation @pitch_id = @p2, @slot_id = @s2, @organizer_id = @u1,
         @reservation_date = @day, @new_reservation_id = @res OUTPUT, @new_match_id = @mat OUTPUT;
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('F3', N'Book a slot for yesterday', N'Rejected (50025)', N'Accepted', 0);
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    INSERT INTO @R (test_id, test_case, expected, actual, ok)
    VALUES ('F3', N'Book a slot for yesterday', N'Rejected (50025)', CONCAT(N'Error ', ERROR_NUMBER()), IIF(ERROR_NUMBER() = 50025, 1, 0));
END CATCH;

SELECT test_id, test_case, expected, actual, status FROM @R ORDER BY test_id;
GO
