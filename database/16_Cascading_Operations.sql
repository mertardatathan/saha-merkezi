-- ============================================================================
-- CME 3401 Database Management Systems - Term Project Phase 3
-- Script 16: Cascading referential actions (run after scripts 01-15)
-- Scripts 01-15 create every foreign key with ON DELETE NO ACTION. This script
-- re-creates five of them where the child row has no meaning without its parent
-- (CASCADE) or where the child must survive (SET NULL). Safe to run repeatedly.
-- ============================================================================
USE [TurfManagementDB];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

BEGIN TRANSACTION;

-- 1. Hourly slot templates belong to their pitch
ALTER TABLE dbo.Pitch_Time_Slots DROP CONSTRAINT IF EXISTS FK_PTS_Pitches;
ALTER TABLE dbo.Pitch_Time_Slots WITH CHECK
    ADD CONSTRAINT FK_PTS_Pitches FOREIGN KEY (pitch_id)
    REFERENCES dbo.Pitches (pitch_id) ON DELETE CASCADE;

-- 2. Memberships end when the club is deleted (players remain)
ALTER TABLE dbo.Team_Members DROP CONSTRAINT IF EXISTS FK_TM_Teams;
ALTER TABLE dbo.Team_Members WITH CHECK
    ADD CONSTRAINT FK_TM_Teams FOREIGN KEY (team_id)
    REFERENCES dbo.Teams (team_id) ON DELETE CASCADE;

-- 3. Applications are removed together with their listing
ALTER TABLE dbo.Mercenary_Applications DROP CONSTRAINT IF EXISTS FK_MA_Listings;
ALTER TABLE dbo.Mercenary_Applications WITH CHECK
    ADD CONSTRAINT FK_MA_Listings FOREIGN KEY (listing_id)
    REFERENCES dbo.Mercenary_Listings (listing_id) ON DELETE CASCADE;

-- 4. The invitation pool is removed together with its match
ALTER TABLE dbo.Match_Squad_Pool DROP CONSTRAINT IF EXISTS FK_MSP_Match;
ALTER TABLE dbo.Match_Squad_Pool WITH CHECK
    ADD CONSTRAINT FK_MSP_Match FOREIGN KEY (match_id)
    REFERENCES dbo.Matches (match_id) ON DELETE CASCADE;

-- 5. Audit records stay when a user is deleted; only the reference is cleared
ALTER TABLE dbo.Sql_Query_Logs DROP CONSTRAINT IF EXISTS FK_SQL_Users;
ALTER TABLE dbo.Sql_Query_Logs WITH CHECK
    ADD CONSTRAINT FK_SQL_Users FOREIGN KEY (executed_by_user_id)
    REFERENCES dbo.Users (user_id) ON DELETE SET NULL;

COMMIT TRANSACTION;
GO

-- Show the result: five rows are expected
SELECT fk.name AS foreign_key,
       OBJECT_NAME(fk.parent_object_id)     AS child_table,
       OBJECT_NAME(fk.referenced_object_id) AS parent_table,
       fk.delete_referential_action_desc    AS on_delete
FROM sys.foreign_keys fk
WHERE fk.delete_referential_action <> 0
ORDER BY child_table;
GO
