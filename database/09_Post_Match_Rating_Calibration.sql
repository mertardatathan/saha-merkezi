-- ============================================================================
-- Saha Merkezi v3.5 — Post-Match 1-10 Rating & Self-Claim Calibration System
-- Computes subtle OVR + Reliability calibration anchored to self-claimed card OVR
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RecalculatePlayerCalibration
    @player_id INT
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH PeerStats AS (
        SELECT
            @player_id AS player_id,
            COUNT(*) AS review_count,
            AVG(CAST(pmr.skill_rating_vote AS FLOAT)) AS avg_vote
        FROM dbo.Post_Match_Reviews pmr
        WHERE pmr.reviewed_id = @player_id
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
            gap = ps.avg_vote - (
                (CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
                 ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating) / 6.0
            ),
            w = CASE
                WHEN ps.review_count >= 5 THEN 0.25
                ELSE 0.08 + 0.04 * ps.review_count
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
                WHEN ROUND(w * gap, 0) < -6 THEN -6.0
                WHEN ROUND(w * gap, 0) > 6 THEN 6.0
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

    -- CON-05: Match must be Completed and both reviewer and reviewed must be Present or Late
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

    -- Collect affected players & matches from inserted + deleted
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
                WHEN ps.review_count >= 5 THEN 0.25
                ELSE 0.08 + 0.04 * ps.review_count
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
                WHEN ROUND(w * gap, 0) < -6 THEN -6.0
                WHEN ROUND(w * gap, 0) > 6 THEN 6.0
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

    -- Recalculate Matches.mvp_player_id for affected matches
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

    -- Refresh mvp_count accurately for players who might be affected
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
