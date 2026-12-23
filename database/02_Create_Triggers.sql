-- ============================================================================
-- CME 3201 / 3401 Database Management Systems - Term Project Phase 2
-- Script 02: Set-Based T-SQL Triggers for Integrity, Karma, Ratings & Standings
-- Enforces: CON-02, CON-03, CON-04, CON-05, CON-07, CON-14, OP-08, OP-16, OP-17, OP-22
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- Trigger 1: Match_Rosters Capacity (CON-03) & Time Overlap (CON-04)
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_MatchRosters_CapacityAndOverlap
ON dbo.Match_Rosters
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- CON-03: Total players in Match_Rosters must not exceed Pitches.max_players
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
        WHERE cnt.current_count > p.max_players
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50003, 'CON-03 Violation: Match roster exceeds physical pitch max_players capacity.', 1;
    END

    -- CON-04: A player cannot belong to two active matches with overlapping slots on the same date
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

-- ============================================================================
-- Trigger 2: Match_Rosters Attendance Penalty & Career Stats (OP-16 & CON-14)
-- Idempotent state-transition checks comparing inserted vs deleted pseudo-tables
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_MatchRosters_AttendanceAndStats
ON dbo.Match_Rosters
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- Compute net aggregate deltas per player across all modified rows (set-based!)
    ;WITH PlayerDeltas AS (
        SELECT
            i.player_id,
            SUM(CASE WHEN i.attendance_status = 'No-Show' AND d.attendance_status <> 'No-Show' THEN 1 ELSE 0 END) AS noshow_delta,
            SUM(CASE WHEN i.attendance_status <> 'No-Show' AND d.attendance_status = 'No-Show' THEN 1 ELSE 0 END) AS noshow_revert_delta,
            SUM(CASE WHEN i.attendance_status IN ('Present', 'Late') AND d.attendance_status = 'Pending' THEN 1
                     WHEN i.attendance_status = 'Pending' AND d.attendance_status IN ('Present', 'Late') THEN -1
                     ELSE 0 END) AS played_delta,
            SUM(CASE WHEN i.attendance_status = 'Present' AND d.attendance_status = 'Pending' THEN 2 ELSE 0 END) AS reward_delta,
            SUM(CAST(i.goals_scored AS INT) - CAST(d.goals_scored AS INT)) AS goals_delta,
            SUM(CAST(i.assists AS INT) - CAST(d.assists AS INT)) AS assists_delta
        FROM inserted i
        INNER JOIN deleted d ON d.roster_id = i.roster_id
        GROUP BY i.player_id
    )
    UPDATE pp
    SET
        pp.no_show_count = CASE
            WHEN pp.no_show_count + pd.noshow_delta - pd.noshow_revert_delta < 0 THEN 0
            ELSE pp.no_show_count + pd.noshow_delta - pd.noshow_revert_delta
        END,
        pp.matches_played = CASE
            WHEN pp.matches_played + pd.played_delta < 0 THEN 0
            ELSE pp.matches_played + pd.played_delta
        END,
        pp.total_goals = CASE
            WHEN pp.total_goals + pd.goals_delta < 0 THEN 0
            ELSE pp.total_goals + pd.goals_delta
        END,
        pp.total_assists = CASE
            WHEN pp.total_assists + pd.assists_delta < 0 THEN 0
            ELSE pp.total_assists + pd.assists_delta
        END,
        pp.reliability_score = CAST(
            CASE
                WHEN CAST(pp.reliability_score AS INT) - (15 * pd.noshow_delta) + (15 * pd.noshow_revert_delta) + pd.reward_delta < 0 THEN 0
                WHEN CAST(pp.reliability_score AS INT) - (15 * pd.noshow_delta) + (15 * pd.noshow_revert_delta) + pd.reward_delta > 100 THEN 100
                ELSE CAST(pp.reliability_score AS INT) - (15 * pd.noshow_delta) + (15 * pd.noshow_revert_delta) + pd.reward_delta
            END AS TINYINT
        )
    FROM dbo.Player_Profiles pp
    INNER JOIN PlayerDeltas pd ON pd.player_id = pp.player_id
    WHERE pd.noshow_delta <> 0
       OR pd.noshow_revert_delta <> 0
       OR pd.played_delta <> 0
       OR pd.reward_delta <> 0
       OR pd.goals_delta <> 0
       OR pd.assists_delta <> 0;
END;
GO

-- ============================================================================
-- Trigger 3: Mercenary_Applications Eligibility Check (CON-02 & CON-04)
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_MercenaryApplications_Eligibility
ON dbo.Mercenary_Applications
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- CON-02: Enforce system-wide 60% reliability floor, listing thresholds, and open status
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.Mercenary_Listings ml ON ml.listing_id = i.listing_id
        INNER JOIN dbo.Player_Profiles pp ON pp.player_id = i.applicant_id
        WHERE ml.status <> 'Open'
           OR ml.quota_filled >= ml.quota_needed
           OR pp.reliability_score < 60
           OR pp.reliability_score < ml.min_reliability_required
           OR pp.overall_rating < ml.min_rating_required
           OR i.applicant_id = ml.captain_id
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50002, 'CON-02 Violation: Applicant fails reliability threshold (>= 60% floor and listing min_reliability_required), skill rating, or listing is not Open.', 1;
    END

    -- Prevent duplicate roster entry or overlapping scheduled match (CON-04)
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.Mercenary_Listings ml ON ml.listing_id = i.listing_id
        INNER JOIN dbo.Matches m1 ON m1.match_id = ml.match_id
        INNER JOIN dbo.Reservations r1 ON r1.reservation_id = m1.reservation_id
        INNER JOIN dbo.Pitch_Time_Slots s1 ON s1.slot_id = r1.slot_id
        INNER JOIN dbo.Match_Rosters mr ON mr.player_id = i.applicant_id
        INNER JOIN dbo.Matches m2 ON m2.match_id = mr.match_id
        INNER JOIN dbo.Reservations r2 ON r2.reservation_id = m2.reservation_id
        INNER JOIN dbo.Pitch_Time_Slots s2 ON s2.slot_id = r2.slot_id
        WHERE m2.match_status IN ('Scheduled', 'Ready')
          AND r2.status IN ('Pending', 'Confirmed')
          AND r1.reservation_date = r2.reservation_date
          AND (
              m2.match_id = m1.match_id
              OR (
                  DATEDIFF(MINUTE, '00:00:00', s1.start_time) <
                      CASE WHEN DATEDIFF(MINUTE, '00:00:00', s2.end_time) <= DATEDIFF(MINUTE, '00:00:00', s2.start_time)
                           THEN 1440 ELSE DATEDIFF(MINUTE, '00:00:00', s2.end_time) END
                  AND DATEDIFF(MINUTE, '00:00:00', s2.start_time) <
                      CASE WHEN DATEDIFF(MINUTE, '00:00:00', s1.end_time) <= DATEDIFF(MINUTE, '00:00:00', s1.start_time)
                           THEN 1440 ELSE DATEDIFF(MINUTE, '00:00:00', s1.end_time) END
              )
          )
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50004, 'CON-04 Violation: Applicant is already confirmed in this match or an overlapping time slot.', 1;
    END
END;
GO

-- ============================================================================
-- Trigger 4: Post_Match_Reviews Eligibility (CON-05) & Rating/MVP Update (OP-17)
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_PostMatchReviews_RatingAndMvp
ON dbo.Post_Match_Reviews
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- CON-05: Match must be Completed and both reviewer and reviewed must be Present or Late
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

    -- OP-17a: Recalculate overall_rating for reviewed players using 60% base attributes + 40% peer votes
    ;WITH PeerAvg AS (
        SELECT
            pmr.reviewed_id AS player_id,
            AVG(CAST(pmr.skill_rating_vote AS FLOAT)) AS avg_peer_skill
        FROM dbo.Post_Match_Reviews pmr
        WHERE pmr.reviewed_id IN (SELECT DISTINCT reviewed_id FROM inserted)
        GROUP BY pmr.reviewed_id
    )
    UPDATE pp
    SET pp.overall_rating = CAST(
        CASE
            WHEN ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.defending_rating + pp.physical_rating) / 5.0) + 0.40 * pa.avg_peer_skill, 0) < 1 THEN 1
            WHEN ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.defending_rating + pp.physical_rating) / 5.0) + 0.40 * pa.avg_peer_skill, 0) > 100 THEN 100
            ELSE ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.defending_rating + pp.physical_rating) / 5.0) + 0.40 * pa.avg_peer_skill, 0)
        END AS TINYINT
    )
    FROM dbo.Player_Profiles pp
    INNER JOIN PeerAvg pa ON pa.player_id = pp.player_id;

    -- OP-17b: Update Matches.mvp_player_id for affected matches based on highest MVP vote count
    ;WITH MvpTallies AS (
        SELECT
            pmr.match_id,
            pmr.reviewed_id,
            COUNT(*) AS vote_count,
            ROW_NUMBER() OVER (PARTITION BY pmr.match_id ORDER BY COUNT(*) DESC, pmr.reviewed_id ASC) AS rn
        FROM dbo.Post_Match_Reviews pmr
        WHERE pmr.is_mvp_vote = 1
          AND pmr.match_id IN (SELECT DISTINCT match_id FROM inserted WHERE is_mvp_vote = 1)
        GROUP BY pmr.match_id, pmr.reviewed_id
    )
    UPDATE m
    SET m.mvp_player_id = mt.reviewed_id
    FROM dbo.Matches m
    INNER JOIN MvpTallies mt ON mt.match_id = m.match_id AND mt.rn = 1;

    -- Refresh mvp_count accurately for affected players
    ;WITH AffectedPlayers AS (
        SELECT DISTINCT reviewed_id AS player_id FROM inserted
    )
    UPDATE pp
    SET pp.mvp_count = (
        SELECT COUNT(*)
        FROM dbo.Matches m
        WHERE m.mvp_player_id = pp.player_id
          AND m.match_status = 'Completed'
    )
    FROM dbo.Player_Profiles pp
    WHERE pp.player_id IN (SELECT player_id FROM AffectedPlayers)
       OR pp.player_id IN (SELECT DISTINCT mvp_player_id FROM dbo.Matches WHERE match_id IN (SELECT DISTINCT match_id FROM inserted) AND mvp_player_id IS NOT NULL);
END;
GO

-- ============================================================================
-- Trigger 5 & 6: Tournament Roster Exclusivity ('Ringer' Fraud - CON-07)
-- Checked both when a team registers for a tournament AND when players join teams
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_TournamentRegistrations_Exclusivity
ON dbo.Tournament_Registrations
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    IF EXISTS (
        SELECT tr.tournament_id, tm.player_id
        FROM dbo.Tournament_Registrations tr
        INNER JOIN dbo.Team_Members tm ON tm.team_id = tr.team_id AND tm.is_active = 1
        WHERE tr.tournament_id IN (SELECT DISTINCT tournament_id FROM inserted)
          AND tr.registration_status IN ('Pending', 'Approved', 'Champion', 'Eliminated')
        GROUP BY tr.tournament_id, tm.player_id
        HAVING COUNT(DISTINCT tr.team_id) > 1
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50007, 'CON-07 Violation (Ringer Fraud): At least one player in this roster is already registered with another team in the same tournament.', 1;
    END
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_TeamMembers_TournamentExclusivity
ON dbo.Team_Members
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    IF EXISTS (
        SELECT tr.tournament_id, tm.player_id
        FROM dbo.Tournament_Registrations tr
        INNER JOIN dbo.Team_Members tm ON tm.team_id = tr.team_id AND tm.is_active = 1
        WHERE tr.registration_status IN ('Pending', 'Approved', 'Champion', 'Eliminated')
          AND tm.player_id IN (SELECT DISTINCT player_id FROM inserted)
        GROUP BY tr.tournament_id, tm.player_id
        HAVING COUNT(DISTINCT tr.team_id) > 1
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50007, 'CON-07 Violation (Ringer Fraud): Adding this player creates a multi-team duplicate in an active tournament.', 1;
    END
END;
GO

-- ============================================================================
-- Trigger 7: Matches Completion -> Automated Tournament Standings (OP-22)
-- Recomputes W/D/L, GF, GA, GD, Pts from completed fixtures idempotently
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_Matches_TournamentStandings
ON dbo.Matches
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (
        SELECT 1 FROM inserted
        WHERE tournament_id IS NOT NULL
          AND match_status = 'Completed'
          AND team_a_id IS NOT NULL
          AND team_b_id IS NOT NULL
    ) RETURN;

    ;WITH AffectedTournaments AS (
        SELECT DISTINCT tournament_id
        FROM inserted
        WHERE tournament_id IS NOT NULL
    ),
    TeamMatchOutcomes AS (
        SELECT m.tournament_id, m.team_a_id AS team_id,
               CASE WHEN m.team_a_score > m.team_b_score THEN 1 ELSE 0 END AS is_win,
               CASE WHEN m.team_a_score = m.team_b_score THEN 1 ELSE 0 END AS is_draw,
               CASE WHEN m.team_a_score < m.team_b_score THEN 1 ELSE 0 END AS is_loss,
               CAST(m.team_a_score AS SMALLINT) AS gf,
               CAST(m.team_b_score AS SMALLINT) AS ga
        FROM dbo.Matches m
        WHERE m.tournament_id IN (SELECT tournament_id FROM AffectedTournaments)
          AND m.match_status = 'Completed'
          AND m.team_a_id IS NOT NULL AND m.team_b_id IS NOT NULL
          AND m.team_a_score IS NOT NULL AND m.team_b_score IS NOT NULL
        UNION ALL
        SELECT m.tournament_id, m.team_b_id AS team_id,
               CASE WHEN m.team_b_score > m.team_a_score THEN 1 ELSE 0 END AS is_win,
               CASE WHEN m.team_b_score = m.team_a_score THEN 1 ELSE 0 END AS is_draw,
               CASE WHEN m.team_b_score < m.team_a_score THEN 1 ELSE 0 END AS is_loss,
               CAST(m.team_b_score AS SMALLINT) AS gf,
               CAST(m.team_a_score AS SMALLINT) AS ga
        FROM dbo.Matches m
        WHERE m.tournament_id IN (SELECT tournament_id FROM AffectedTournaments)
          AND m.match_status = 'Completed'
          AND m.team_a_id IS NOT NULL AND m.team_b_id IS NOT NULL
          AND m.team_a_score IS NOT NULL AND m.team_b_score IS NOT NULL
    ),
    AggStandings AS (
        SELECT
            tmo.tournament_id,
            tmo.team_id,
            COUNT(*) AS mp,
            SUM(tmo.is_win) AS w,
            SUM(tmo.is_draw) AS d,
            SUM(tmo.is_loss) AS l,
            SUM(tmo.gf) AS gf,
            SUM(tmo.ga) AS ga,
            SUM(tmo.gf) - SUM(tmo.ga) AS gd,
            SUM(tmo.is_win * 3 + tmo.is_draw * 1) AS pts
        FROM TeamMatchOutcomes tmo
        GROUP BY tmo.tournament_id, tmo.team_id
    )
    UPDATE tr
    SET
        tr.matches_played  = ISNULL(a.mp, 0),
        tr.wins            = ISNULL(a.w, 0),
        tr.draws           = ISNULL(a.d, 0),
        tr.losses          = ISNULL(a.l, 0),
        tr.goals_for       = ISNULL(a.gf, 0),
        tr.goals_against   = ISNULL(a.ga, 0),
        tr.goal_difference = ISNULL(a.gd, 0),
        tr.total_points    = ISNULL(a.pts, 0)
    FROM dbo.Tournament_Registrations tr
    LEFT JOIN AggStandings a
        ON a.tournament_id = tr.tournament_id AND a.team_id = tr.team_id
    WHERE tr.tournament_id IN (SELECT tournament_id FROM AffectedTournaments);
END;
GO

-- ============================================================================
-- Trigger 8: Reservations Cancellation -> Promote First Waitlist Captain (OP-08)
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_Reservations_CancelWaitlistPromote
ON dbo.Reservations
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN deleted d ON d.reservation_id = i.reservation_id
        WHERE i.status = 'Cancelled' AND d.status IN ('Pending', 'Confirmed')
    ) RETURN;

    ;WITH CancelledSlots AS (
        SELECT DISTINCT i.pitch_id, i.slot_id, i.reservation_date
        FROM inserted i
        INNER JOIN deleted d ON d.reservation_id = i.reservation_id
        WHERE i.status = 'Cancelled' AND d.status IN ('Pending', 'Confirmed')
    ),
    FirstWaitlist AS (
        SELECT
            wl.waitlist_id,
            ROW_NUMBER() OVER (PARTITION BY wl.pitch_id, wl.slot_id, wl.target_date ORDER BY wl.queue_position ASC, wl.created_at ASC) AS rn
        FROM dbo.Waitlist_Entries wl
        INNER JOIN CancelledSlots cs
            ON cs.pitch_id = wl.pitch_id
           AND cs.slot_id = wl.slot_id
           AND cs.reservation_date = wl.target_date
        WHERE wl.status = 'Waiting'
    )
    UPDATE wl
    SET wl.status = 'Notified'
    FROM dbo.Waitlist_Entries wl
    INNER JOIN FirstWaitlist fw ON fw.waitlist_id = wl.waitlist_id
    WHERE fw.rn = 1;
END;
GO

PRINT 'Script 02 completed: All 8 set-based T-SQL triggers created successfully.';
GO
