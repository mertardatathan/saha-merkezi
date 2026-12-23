-- ============================================================================
-- Saha Merkezi v3.3 — Player Card (6-Metric FUT Card) & Profile Extensions
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.Player_Profiles', 'dribbling_rating') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD dribbling_rating TINYINT NOT NULL CONSTRAINT DF_PP_Dribbling DEFAULT (70);
IF COL_LENGTH('dbo.Player_Profiles', 'card_name') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD card_name NVARCHAR(30) NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'card_position') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD card_position VARCHAR(6) NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'nationality') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD nationality VARCHAR(8) NOT NULL CONSTRAINT DF_PP_Nationality DEFAULT ('TR');
IF COL_LENGTH('dbo.Player_Profiles', 'jersey_number') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD jersey_number TINYINT NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'height_cm') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD height_cm SMALLINT NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'weight_kg') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD weight_kg SMALLINT NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'bio_note') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD bio_note NVARCHAR(280) NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'avatar_url') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD avatar_url NVARCHAR(MAX) NULL;
IF COL_LENGTH('dbo.Player_Profiles', 'avatar_zoom') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD avatar_zoom DECIMAL(4,2) NOT NULL CONSTRAINT DF_PP_AvatarZoom DEFAULT (1.00);
IF COL_LENGTH('dbo.Player_Profiles', 'avatar_offset_x') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD avatar_offset_x SMALLINT NOT NULL CONSTRAINT DF_PP_AvatarOffX DEFAULT (0);
IF COL_LENGTH('dbo.Player_Profiles', 'avatar_offset_y') IS NULL
    ALTER TABLE dbo.Player_Profiles ADD avatar_offset_y SMALLINT NOT NULL CONSTRAINT DF_PP_AvatarOffY DEFAULT (0);
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PP_Dribbling')
    ALTER TABLE dbo.Player_Profiles ADD CONSTRAINT CK_PP_Dribbling CHECK (dribbling_rating BETWEEN 1 AND 100);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PP_JerseyNumber')
    ALTER TABLE dbo.Player_Profiles ADD CONSTRAINT CK_PP_JerseyNumber CHECK (jersey_number IS NULL OR jersey_number BETWEEN 1 AND 99);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PP_HeightCm')
    ALTER TABLE dbo.Player_Profiles ADD CONSTRAINT CK_PP_HeightCm CHECK (height_cm IS NULL OR height_cm BETWEEN 120 AND 230);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PP_WeightKg')
    ALTER TABLE dbo.Player_Profiles ADD CONSTRAINT CK_PP_WeightKg CHECK (weight_kg IS NULL OR weight_kg BETWEEN 35 AND 160);
GO

UPDATE dbo.Player_Profiles
SET
    dribbling_rating = 80,
    card_name = N'MERT ARDA',
    card_position = 'GK',
    nationality = 'TR'
WHERE player_id = 1
  AND card_name IS NULL;
GO

-- Update OP-17 trigger to average all 6 FIFA card attributes including dribbling_rating
CREATE OR ALTER TRIGGER dbo.trg_PostMatchReviews_RatingAndMvp
ON dbo.Post_Match_Reviews
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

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
            WHEN ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.dribbling_rating + pp.defending_rating + pp.physical_rating) / 6.0) + 0.40 * pa.avg_peer_skill, 0) < 1 THEN 1
            WHEN ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.dribbling_rating + pp.defending_rating + pp.physical_rating) / 6.0) + 0.40 * pa.avg_peer_skill, 0) > 100 THEN 100
            ELSE ROUND(0.60 * ((CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating + pp.dribbling_rating + pp.defending_rating + pp.physical_rating) / 6.0) + 0.40 * pa.avg_peer_skill, 0)
        END AS TINYINT
    )
    FROM dbo.Player_Profiles pp
    INNER JOIN PeerAvg pa ON pa.player_id = pp.player_id;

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
