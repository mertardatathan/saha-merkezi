-- ============================================================================
-- Saha Merkezi v4.5 Migration:
-- Email verification support for player registration (6-digit hashed OTP codes)
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Track email verification status on dbo.Users (existing users default to verified = 1)
IF COL_LENGTH('dbo.Users', 'is_email_verified') IS NULL
BEGIN
    ALTER TABLE dbo.Users
        ADD is_email_verified BIT NOT NULL CONSTRAINT DF_Users_IsEmailVerified DEFAULT 1;
END
GO

-- 2. Create dbo.Email_Verification_Codes table for short-lived hashed 6-digit codes
IF OBJECT_ID('dbo.Email_Verification_Codes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Email_Verification_Codes (
        verification_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        email           NVARCHAR(120)     NOT NULL,
        code_hash       CHAR(64)          NOT NULL,
        attempt_count   TINYINT           NOT NULL CONSTRAINT DF_EVC_Attempts DEFAULT 0,
        is_used         BIT               NOT NULL CONSTRAINT DF_EVC_Used DEFAULT 0,
        expires_at      DATETIME2(0)      NOT NULL,
        created_at      DATETIME2(0)      NOT NULL CONSTRAINT DF_EVC_Created DEFAULT SYSDATETIME()
    );
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.Email_Verification_Codes')
      AND name = 'IX_EmailVerificationCodes_Email_Active'
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_EmailVerificationCodes_Email_Active
        ON dbo.Email_Verification_Codes (email, is_used, expires_at DESC);
END
GO
