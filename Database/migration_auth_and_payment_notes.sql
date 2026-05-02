-- ============================================================
--  Migration: Add Authentication + Payment Notes
--  Run this on your DentalClinicSystem database
-- ============================================================

USE DentalClinicSystem;
GO

-- ─────────────────────────────────────────────────────────────
--  1. SystemUser — for login/register authentication
--     Roles: 'admin' | 'doctor' | 'patient'
-- ─────────────────────────────────────────────────────────────
IF OBJECT_ID('dbo.SystemUser', 'U') IS NULL
BEGIN
    CREATE TABLE SystemUser (
        User_ID       INT           IDENTITY(1,1) PRIMARY KEY,
        Name          NVARCHAR(100) NOT NULL,
        Email         NVARCHAR(100) NOT NULL UNIQUE,
        Password_Hash NVARCHAR(255) NOT NULL,
        Role          NVARCHAR(20)  NOT NULL DEFAULT 'patient',
        -- 'admin' | 'doctor' | 'patient'
        Is_Active     BIT           NOT NULL DEFAULT 1,
        Created_At    DATETIME      NOT NULL DEFAULT GETDATE(),

        CONSTRAINT CK_SystemUser_Role CHECK (Role IN ('admin', 'doctor', 'patient'))
    );
    PRINT 'Table SystemUser created.';

    -- Default admin account — update password via /api/auth/register
    INSERT INTO SystemUser (Name, Email, Password_Hash, Role)
    VALUES (
        'Admin',
        'admin@dental.com',
        'f1a2b3c4_PLACEHOLDER_run_register_to_get_real_hash',
        'admin'
    );
    PRINT 'Default admin inserted.';
END
ELSE
BEGIN
    -- Drop old constraint if it doesn't include the new roles
    IF EXISTS (
        SELECT 1 FROM sys.check_constraints
        WHERE name = 'CK_SystemUser_Role'
          AND parent_object_id = OBJECT_ID('dbo.SystemUser')
    )
    BEGIN
        DECLARE @def NVARCHAR(MAX);
        SELECT @def = definition FROM sys.check_constraints WHERE name = 'CK_SystemUser_Role';
        IF @def NOT LIKE '%doctor%'
        BEGIN
            ALTER TABLE SystemUser DROP CONSTRAINT CK_SystemUser_Role;
            ALTER TABLE SystemUser ADD CONSTRAINT CK_SystemUser_Role
                CHECK (Role IN ('admin', 'doctor', 'patient'));
            PRINT 'Role constraint updated to include doctor and patient.';
        END
    END
    -- Migrate old 'staff' rows
    UPDATE SystemUser SET Role = 'admin' WHERE Role = 'staff';
    PRINT 'SystemUser table already exists — updated.';
END
GO

-- ─────────────────────────────────────────────────────────────
--  2. Add Notes column to Payment (if not already present)
-- ─────────────────────────────────────────────────────────────
IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Payment') AND name = 'Notes'
)
BEGIN
    ALTER TABLE Payment ADD Notes NVARCHAR(500) NULL;
    PRINT 'Column Payment.Notes added.';
END
GO

PRINT 'Migration complete! Roles: admin | doctor | patient';
