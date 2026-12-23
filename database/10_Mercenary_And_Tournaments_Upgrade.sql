/* ============================================================================
 * 10_Mercenary_And_Tournaments_Upgrade.sql
 * Additive migration for Saha Merkezi v3.6:
 *   1) Add target_slot_key VARCHAR(15) NULL to dbo.Mercenary_Listings
 *   2) Make dbo.sp_ApproveMercenaryApplicant collision-safe against UQ_MR_SidePosition
 * ============================================================================ */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.Mercenary_Listings', 'target_slot_key') IS NULL
BEGIN
    ALTER TABLE dbo.Mercenary_Listings
    ADD target_slot_key VARCHAR(15) NULL;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ApproveMercenaryApplicant
    @application_id    INT,
    @captain_id        INT,
    @tactical_position VARCHAR(15) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @listing_id INT;
    DECLARE @match_id INT;
    DECLARE @applicant_id INT;
    DECLARE @target_side CHAR(1);
    DECLARE @needed_pos VARCHAR(10);
    DECLARE @listing_slot_key VARCHAR(15);
    DECLARE @final_pos VARCHAR(15);
    DECLARE @probe_idx INT;
    DECLARE @candidate_pos VARCHAR(15);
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
            @needed_pos = ml.needed_position,
            @listing_slot_key = ml.target_slot_key,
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

        SET @final_pos = COALESCE(
            NULLIF(LTRIM(RTRIM(@tactical_position)), ''),
            NULLIF(LTRIM(RTRIM(@listing_slot_key)), ''),
            LEFT(CONCAT(@target_side, '_', @needed_pos, '1'), 15)
        );

        IF EXISTS (
            SELECT 1
            FROM dbo.Match_Rosters mr
            WHERE mr.match_id = @match_id
              AND mr.team_side = @target_side
              AND mr.tactical_position = @final_pos
        )
        BEGIN
            SET @final_pos = NULL;
            SET @probe_idx = 1;
            WHILE @probe_idx <= 11 AND @final_pos IS NULL
            BEGIN
                SET @candidate_pos = LEFT(CONCAT(@target_side, '_', @needed_pos, @probe_idx), 15);
                IF NOT EXISTS (
                    SELECT 1
                    FROM dbo.Match_Rosters mr
                    WHERE mr.match_id = @match_id
                      AND mr.team_side = @target_side
                      AND mr.tactical_position = @candidate_pos
                )
                BEGIN
                    SET @final_pos = @candidate_pos;
                END
                SET @probe_idx = @probe_idx + 1;
            END

            IF @final_pos IS NULL
                SET @final_pos = LEFT(CONCAT(@target_side, '_MERC', @application_id), 15);
        END

        UPDATE dbo.Mercenary_Applications
        SET status = 'Accepted'
        WHERE application_id = @application_id;

        INSERT INTO dbo.Match_Rosters (
            match_id, player_id, team_side, tactical_position,
            is_captain, recruitment_source, allocated_fee_share, payment_status
        )
        VALUES (
            @match_id, @applicant_id, @target_side, @final_pos,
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
