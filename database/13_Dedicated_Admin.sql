-- ============================================================================
-- Saha Merkezi - Dedicated System Admin Account Template
-- Idempotent script (no USE statement) safe for local TurfManagementDB.
-- Credentials and password hashes are intentionally replaced with placeholders.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

BEGIN TRANSACTION;

DECLARE @adminId INT = (
    SELECT TOP (1) user_id
    FROM dbo.Users
    WHERE role = 'Admin'
      AND LOWER(username) <> 'demo_player'
    ORDER BY user_id ASC
);

IF @adminId IS NULL
BEGIN
    SET @adminId = (
        SELECT TOP (1) user_id
        FROM dbo.Users
        WHERE LOWER(username) = 'admin'
           OR LOWER(email) = 'admin@sahamerkezi.com'
        ORDER BY user_id ASC
    );
END

IF @adminId IS NULL
BEGIN
    INSERT INTO dbo.Users
        (full_name, username, email, phone_number, password_hash, role, is_active, is_email_verified)
    VALUES
        (
            N'Saha Merkezi Yönetici',
            'admin_demo',
            'admin@example.com',
            '+905000000001',
            'PBKDF2$PLACEHOLDER_SET_VIA_APP_OR_HASHER',
            'Admin',
            1,
            1
        );

    SET @adminId = CAST(SCOPE_IDENTITY() AS INT);
END
ELSE
BEGIN
    UPDATE dbo.Users
    SET full_name = N'Saha Merkezi Yönetici',
        username = 'admin_demo',
        email = 'admin@example.com',
        phone_number = '+905000000001',
        password_hash = 'PBKDF2$PLACEHOLDER_SET_VIA_APP_OR_HASHER',
        role = 'Admin',
        is_active = 1,
        is_email_verified = 1
    WHERE user_id = @adminId;
END

UPDATE dbo.Facilities SET owner_id = @adminId;
UPDATE dbo.Tournaments SET organizer_id = @adminId;

UPDATE dbo.Users
SET role = 'Player'
WHERE LOWER(username) = 'demo_player';

COMMIT TRANSACTION;
GO
