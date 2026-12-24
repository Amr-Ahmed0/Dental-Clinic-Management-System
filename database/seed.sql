-- ============================================================
--  Dental Clinic Management System — Sample Seed Data
-- ============================================================
USE DentalClinicSystem;
GO

-- Doctors
IF NOT EXISTS (SELECT 1 FROM dbo.Doctor)
BEGIN
    INSERT INTO dbo.Doctor (Name, Specialty, Phone, Email, WorkingHours)
    VALUES
    (N'Dr. Ali Ahmed',    N'General Dentist', N'555-0101', N'ali@clinic.example',   N'Sun-Thu 09:00-17:00'),
    (N'Dr. Laila Khaled', N'Orthodontist',    N'555-0102', N'laila@clinic.example', N'Mon-Fri 10:00-18:00'),
    (N'Dr. Omar Youssef', N'Oral Surgeon',    N'555-0103', N'omar@clinic.example',  N'Sat-Wed 08:00-16:00');
END
GO

-- Patients
IF NOT EXISTS (SELECT 1 FROM dbo.Patient)
BEGIN
    INSERT INTO dbo.Patient (First_Name, Last_Name, Gender, DateOfBirth, Phone, Address, Email, MedicalHistory)
    VALUES
    (N'John',  N'Smith',  N'Male',   '1990-03-15', N'555-1001', N'Cairo',      N'john@clinic.example',  N'No known allergies'),
    (N'Maria', N'Garcia', N'Female', '1994-07-22', N'555-1002', N'Alexandria', N'maria@clinic.example', N'Penicillin allergy'),
    (N'Youssef', N'Nabil', N'Male',  '1987-11-30', N'555-1003', N'Giza',       N'youssef@clinic.example', N'None');
END
GO

-- Treatments
IF NOT EXISTS (SELECT 1 FROM dbo.Treatment)
BEGIN
    INSERT INTO dbo.Treatment (Treatment_Name, Description, Cost)
    VALUES
    (N'Teeth Cleaning',  N'Professional cleaning and scaling', 150.00),
    (N'Tooth Filling',   N'Composite resin filling',           200.00),
    (N'Root Canal',      N'Endodontic treatment',              800.00),
    (N'Teeth Whitening', N'In-office bleaching',               500.00);
END
GO

-- Appointments
IF NOT EXISTS (SELECT 1 FROM dbo.Appointment)
BEGIN
    INSERT INTO dbo.Appointment (Patient_ID, Doctor_ID, AppointmentDate, Appointment_Time, Status, Reason)
    VALUES
    ((SELECT TOP 1 Patient_ID FROM dbo.Patient WHERE Email = N'john@clinic.example'),
     (SELECT TOP 1 Doctor_ID  FROM dbo.Doctor  WHERE Email = N'ali@clinic.example'),
     CONVERT(date, GETDATE()), '10:00:00', N'Completed', N'Routine checkup'),

    ((SELECT TOP 1 Patient_ID FROM dbo.Patient WHERE Email = N'maria@clinic.example'),
     (SELECT TOP 1 Doctor_ID  FROM dbo.Doctor  WHERE Email = N'laila@clinic.example'),
     DATEADD(DAY, 1, CONVERT(date, GETDATE())), '14:00:00', N'Scheduled', N'Orthodontic consultation');
END
GO

-- Visits
IF NOT EXISTS (SELECT 1 FROM dbo.Visit)
BEGIN
    INSERT INTO dbo.Visit (Appointment_ID, Diagnosis, Notes, Visit_Date)
    VALUES
    ((SELECT TOP 1 Appointment_ID FROM dbo.Appointment WHERE Status = N'Completed'),
     N'Mild plaque buildup', N'Routine cleaning performed.', CONVERT(date, GETDATE()));
END
GO

-- Visit_Treatment
IF NOT EXISTS (SELECT 1 FROM dbo.Visit_Treatment)
BEGIN
    INSERT INTO dbo.Visit_Treatment (Visit_ID, Treatment_ID, Quantity)
    VALUES
    ((SELECT TOP 1 Visit_ID FROM dbo.Visit),
     (SELECT TOP 1 Treatment_ID FROM dbo.Treatment WHERE Treatment_Name = N'Teeth Cleaning'),
     1);
END
GO

-- Invoices
IF NOT EXISTS (SELECT 1 FROM dbo.Invoice)
BEGIN
    INSERT INTO dbo.Invoice (Visit_ID, Total_Amount, Discount, Final_Amount, Status)
    VALUES
    ((SELECT TOP 1 Visit_ID FROM dbo.Visit), 150.00, 0.00, 150.00, N'Partial');
END
GO

-- Payments
IF NOT EXISTS (SELECT 1 FROM dbo.Payment)
BEGIN
    INSERT INTO dbo.Payment (Invoice_ID, Payment_Date, Amount, Payment_Method)
    VALUES
    ((SELECT TOP 1 Invoice_ID FROM dbo.Invoice), CONVERT(date, GETDATE()), 100.00, N'Cash');
END
GO
