-- ============================================================
--  Dental Clinic Management System — Database Schema
--  Compatible with: Microsoft SQL Server 2016+
-- ============================================================

USE master;
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'DentalClinicSystem')
BEGIN
    CREATE DATABASE DentalClinicSystem;
END
GO

USE DentalClinicSystem;
GO

-- Patient
IF OBJECT_ID('dbo.Patient', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Patient (
        Patient_ID     INT           IDENTITY(1,1) PRIMARY KEY,
        First_Name     NVARCHAR(50)  NOT NULL,
        Last_Name      NVARCHAR(50)  NOT NULL,
        Gender         NVARCHAR(10)  NULL,
        DateOfBirth    DATE          NULL,
        Phone          NVARCHAR(20)  NULL,
        Address        NVARCHAR(300) NULL,
        Email          NVARCHAR(100) NULL,
        MedicalHistory NVARCHAR(MAX) NULL,
        Created_At     DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- Doctor
IF OBJECT_ID('dbo.Doctor', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Doctor (
        Doctor_ID    INT           IDENTITY(1,1) PRIMARY KEY,
        Name         NVARCHAR(100) NOT NULL,
        Specialty    NVARCHAR(100) NULL,
        Phone        NVARCHAR(20)  NULL,
        Email        NVARCHAR(100) NULL,
        WorkingHours NVARCHAR(100) NULL,
        Created_At   DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- Treatment
IF OBJECT_ID('dbo.Treatment', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Treatment (
        Treatment_ID   INT            IDENTITY(1,1) PRIMARY KEY,
        Treatment_Name NVARCHAR(100)  NOT NULL,
        Description    NVARCHAR(MAX)  NULL,
        Cost           DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        Created_At     DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT CK_Treatment_Cost CHECK (Cost >= 0)
    );
END
GO

-- Appointment
IF OBJECT_ID('dbo.Appointment', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Appointment (
        Appointment_ID   INT           IDENTITY(1,1) PRIMARY KEY,
        Patient_ID       INT           NOT NULL,
        Doctor_ID        INT           NOT NULL,
        AppointmentDate  DATE          NOT NULL,
        Appointment_Time TIME          NOT NULL,
        Status           NVARCHAR(20)  NOT NULL DEFAULT 'Scheduled',
        Reason           NVARCHAR(MAX) NULL,
        Created_At       DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_Appointment_Patient FOREIGN KEY (Patient_ID)
            REFERENCES dbo.Patient(Patient_ID) ON DELETE CASCADE,
        CONSTRAINT FK_Appointment_Doctor  FOREIGN KEY (Doctor_ID)
            REFERENCES dbo.Doctor(Doctor_ID)  ON DELETE CASCADE,
        CONSTRAINT CK_Appointment_Status CHECK (
            Status IN ('Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'No-Show')
        )
    );
END
GO

-- Visit (1:1 with Appointment)
IF OBJECT_ID('dbo.Visit', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Visit (
        Visit_ID       INT           IDENTITY(1,1) PRIMARY KEY,
        Appointment_ID INT           NOT NULL UNIQUE,
        Diagnosis      NVARCHAR(MAX) NULL,
        Notes          NVARCHAR(MAX) NULL,
        Visit_Date     DATE          NOT NULL,
        Created_At     DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_Visit_Appointment FOREIGN KEY (Appointment_ID)
            REFERENCES dbo.Appointment(Appointment_ID) ON DELETE CASCADE
    );
END
GO

-- Visit_Treatment (M:N junction)
IF OBJECT_ID('dbo.Visit_Treatment', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Visit_Treatment (
        VT_ID        INT IDENTITY(1,1) PRIMARY KEY,
        Visit_ID     INT NOT NULL,
        Treatment_ID INT NOT NULL,
        Quantity     INT NOT NULL DEFAULT 1,

        CONSTRAINT FK_VT_Visit     FOREIGN KEY (Visit_ID)
            REFERENCES dbo.Visit(Visit_ID)         ON DELETE CASCADE,
        CONSTRAINT FK_VT_Treatment FOREIGN KEY (Treatment_ID)
            REFERENCES dbo.Treatment(Treatment_ID) ON DELETE NO ACTION,
        CONSTRAINT UQ_VT UNIQUE (Visit_ID, Treatment_ID),
        CONSTRAINT CK_VT_Quantity CHECK (Quantity > 0)
    );
END
GO

-- Invoice (1:1 with Visit)
IF OBJECT_ID('dbo.Invoice', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Invoice (
        Invoice_ID   INT            IDENTITY(1,1) PRIMARY KEY,
        Visit_ID     INT            NOT NULL UNIQUE,
        Total_Amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        Discount     DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        Final_Amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        Status       NVARCHAR(20)   NOT NULL DEFAULT 'Unpaid',
        Created_At   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_Invoice_Visit FOREIGN KEY (Visit_ID)
            REFERENCES dbo.Visit(Visit_ID) ON DELETE CASCADE,
        CONSTRAINT CK_Invoice_Status CHECK (
            Status IN ('Paid', 'Unpaid', 'Cancelled', 'Partial')
        ),
        CONSTRAINT CK_Invoice_Amounts CHECK (
            Total_Amount >= 0 AND Discount >= 0 AND Final_Amount >= 0
        )
    );
END
GO

-- Payment
IF OBJECT_ID('dbo.Payment', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Payment (
        Payment_ID     INT            IDENTITY(1,1) PRIMARY KEY,
        Invoice_ID     INT            NOT NULL,
        Payment_Date   DATE           NOT NULL,
        Amount         DECIMAL(10, 2) NOT NULL,
        Payment_Method NVARCHAR(50)   NOT NULL,
        Created_At     DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_Payment_Invoice FOREIGN KEY (Invoice_ID)
            REFERENCES dbo.Invoice(Invoice_ID) ON DELETE CASCADE,
        CONSTRAINT CK_Payment_Amount CHECK (Amount > 0),
        CONSTRAINT CK_Payment_Method CHECK (
            Payment_Method IN ('Cash', 'Card', 'Insurance', 'Bank Transfer', 'Online')
        )
    );
END
GO
