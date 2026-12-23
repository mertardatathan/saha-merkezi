-- ============================================================================
-- CME 3201 / 3401 Database Management Systems - Term Project Phase 2
-- Script 05: Automated Verification of All 17 Tables, Constraints, Triggers & Procs
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

PRINT '=== 1. ROW COUNTS ACROSS ALL 17 TABLES ===';
SELECT
    t.name AS TableName,
    SUM(p.rows) AS RowCountValue
FROM sys.tables t
INNER JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
GROUP BY t.name
ORDER BY t.name;
GO

-- ============================================================================
-- TEST A: CON-01 Double-Booking Rejection (pitch=1, slot=3, date=2026-12-04 already booked)
-- ============================================================================
DECLARE @resId INT, @mId INT;
BEGIN TRY
    EXEC dbo.sp_CreateAtomicReservation
        @pitch_id = 1, @slot_id = 3, @organizer_id = 9,
        @reservation_date = '2026-12-04', @reservation_type = 'Single',
        @deposit_paid = 0.00, @team_a_name = N'Burak Squad', @team_b_name = N'Rivals',
        @new_reservation_id = @resId OUTPUT, @new_match_id = @mId OUTPUT;
    PRINT 'FAIL: CON-01 allowed a double booking!';
END TRY
BEGIN CATCH
    PRINT 'PASS: CON-01 rejected double booking -> ' + ERROR_MESSAGE();
END CATCH
GO

-- ============================================================================
-- TEST B: CON-02 Low-Reliability Player (player_id=10, karma=55) Rejection
-- ============================================================================
BEGIN TRY
    INSERT INTO dbo.Mercenary_Applications (listing_id, applicant_id, application_note)
    VALUES (1, 10, N'Should be blocked by CON-02 because karma = 55');
    PRINT 'FAIL: CON-02 allowed low-reliability applicant!';
END TRY
BEGIN CATCH
    PRINT 'PASS: CON-02 blocked low-reliability applicant -> ' + ERROR_MESSAGE();
END CATCH
GO

-- ============================================================================
-- TEST C: OP-14 & CON-10 Atomic Mercenary Approval + Exact 1,350.00 TL Split-Fee Check
-- ============================================================================
DECLARE @appId INT;
SELECT @appId = application_id FROM dbo.Mercenary_Applications WHERE listing_id = 1 AND applicant_id = 6;

EXEC dbo.sp_ApproveMercenaryApplicant
    @application_id = @appId,
    @captain_id = 5,
    @tactical_position = 'B_GK';

SELECT
    match_id,
    team_a_count,
    team_b_count,
    allocated_fee_sum,
    total_price
FROM dbo.vw_Match_Tactical_Balance
WHERE match_id = 1;

IF EXISTS (SELECT 1 FROM dbo.vw_Match_Tactical_Balance WHERE match_id = 1 AND team_a_count = 7 AND team_b_count = 7 AND allocated_fee_sum = total_price AND total_price = 1350.00)
    PRINT 'PASS: OP-14 & CON-10 approved GK Mert atomically and preserved exact 1350.00 TL total.';
ELSE
    PRINT 'FAIL: OP-14 / CON-10 split-fee conservation mismatch!';
GO

-- ============================================================================
-- TEST D: OP-16 & CON-14 Idempotent 'No-Show' Penalty Trigger (-15 reliability)
-- Test on an unused player (player_id=20 in Match 3) inside a rolled-back verification or revert cleanly
-- ============================================================================
BEGIN TRANSACTION;
    -- Insert player 20 (reliability 92) into Match 3 as Pending, then mark No-Show twice!
    INSERT INTO dbo.Match_Rosters (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
    VALUES (3, 20, 'A', 'A_GK', 0, 'Invited', 0.00, 'Exempt');

    DECLARE @relBefore TINYINT;
    SELECT @relBefore = reliability_score FROM dbo.Player_Profiles WHERE player_id = 20;

    UPDATE dbo.Match_Rosters SET attendance_status = 'No-Show' WHERE match_id = 3 AND player_id = 20;
    -- Repeat identical No-Show update (CON-14 idempotency test: must NOT deduct a second time!)
    UPDATE dbo.Match_Rosters SET attendance_status = 'No-Show' WHERE match_id = 3 AND player_id = 20;

    DECLARE @relAfter TINYINT;
    SELECT @relAfter = reliability_score FROM dbo.Player_Profiles WHERE player_id = 20;

    IF @relAfter = @relBefore - 15
        PRINT 'PASS: OP-16 & CON-14 deducted -15 once (from ' + CAST(@relBefore AS VARCHAR(10)) + ' to ' + CAST(@relAfter AS VARCHAR(10)) + ').';
    ELSE
        PRINT 'FAIL: OP-16 / CON-14 expected ' + CAST(@relBefore - 15 AS VARCHAR(10)) + ', got ' + CAST(@relAfter AS VARCHAR(10));
ROLLBACK TRANSACTION; -- Keep seed data clean
GO

-- ============================================================================
-- TEST E: CON-07 Tournament 'Ringer' Fraud Rejection
-- Attempt to add player_id=5 (already in Team 1 'DEÜ CENG FC' in Tournament 1) into Team 2 ('Bornova United')
-- ============================================================================
BEGIN TRY
    INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number, is_active)
    VALUES (2, 5, 'Substitute', 99, 1);
    PRINT 'FAIL: CON-07 allowed duplicate tournament ringer player!';
END TRY
BEGIN CATCH
    PRINT 'PASS: CON-07 blocked duplicate tournament ringer -> ' + ERROR_MESSAGE();
END CATCH
GO

-- ============================================================================
-- TEST F: OP-22 Live Tournament Standings & Top Scorers Views
-- ============================================================================
PRINT '=== LIVE TOURNAMENT STANDINGS (vw_Tournament_Live_Standings) ===';
SELECT tournament_name, group_code, team_name, matches_played, wins, draws, losses, goals_for, goals_against, goal_difference, total_points
FROM dbo.vw_Tournament_Live_Standings
ORDER BY group_code, total_points DESC, goal_difference DESC;

IF EXISTS (SELECT 1 FROM dbo.vw_Tournament_Live_Standings WHERE team_id = 1 AND matches_played = 1 AND wins = 1 AND total_points = 3 AND goal_difference = 2)
    PRINT 'PASS: OP-22 live tournament standings automatically updated (DEU CENG FC +3 pts, +2 GD).';
ELSE
    PRINT 'FAIL: OP-22 standings trigger did not update Tournament_Registrations!';
GO
