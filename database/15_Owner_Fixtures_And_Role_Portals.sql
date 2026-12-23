SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.Matches', 'fixture_round') IS NULL
BEGIN
    ALTER TABLE dbo.Matches
    ADD fixture_round TINYINT NULL;
END
GO

IF COL_LENGTH('dbo.Matches', 'fixture_stage') IS NULL
BEGIN
    ALTER TABLE dbo.Matches
    ADD fixture_stage NVARCHAR(60) NULL;
END
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_Matches_Tournament_FixtureOrder'
      AND object_id = OBJECT_ID('dbo.Matches')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Matches_Tournament_FixtureOrder
    ON dbo.Matches (tournament_id, fixture_round, match_id)
    WHERE tournament_id IS NOT NULL;
END
GO
