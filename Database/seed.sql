-- ============================================================
--  Dental Clinic — Seed Data (Sample / Demo)
-- ============================================================
USE DentalClinicSystem;
GO

-- ── Doctors ──────────────────────────────────────────────────
INSERT INTO Doctor (Name, Specialty, Phone, Email, WorkingHours) VALUES
('Dr. Ahmed Hassan',  'General Dentist',    '01012345678', 'ahmed@dental.com',  'Sun-Thu 09:00-17:00'),
('Dr. Laila Khaled',  'Orthodontist',       '01198765432', 'laila@dental.com',  'Mon-Fri 10:00-18:00'),
('Dr. Omar Youssef',  'Oral Surgeon',       '01234567890', 'omar@dental.com',   'Sat-Wed 08:00-16:00'),
('Dr. Sara Mostafa',  'Pediatric Dentist',  '01123456789', 'sara@dental.com',   'Sun-Thu 09:00-15:00');
GO

-- ── Treatments ───────────────────────────────────────────────
INSERT INTO Treatment (Treatment_Name, Description, Cost) VALUES
('Teeth Cleaning',      'Professional cleaning and scaling',            150.00),
('Tooth Filling',       'Composite resin filling for cavities',         200.00),
('Root Canal',          'Endodontic treatment for infected pulp',       800.00),
('Tooth Extraction',    'Simple or surgical tooth removal',             300.00),
('Teeth Whitening',     'In-office bleaching treatment',                500.00),
('Dental Crown',        'Porcelain crown restoration',                  1200.00),
('Dental Bridge',       '3-unit porcelain fixed bridge',                2000.00),
('Braces (Orthodontic)','Full orthodontic braces treatment',            5000.00),
('X-Ray (Single)',      'Periapical radiograph',                         80.00),
('Dental Implant',      'Titanium implant + abutment + crown',         3500.00);
GO

-- ── Patients ─────────────────────────────────────────────────
INSERT INTO Patient (First_Name, Last_Name, Gender, DateOfBirth, Phone, Address, Email, MedicalHistory) VALUES
('Omar',   'Ali',      'Male',   '1990-03-15', '01011111111', 'Cairo, Egypt',       'omar.ali@email.com',    'No known allergies'),
('Sarah',  'Mohamed',  'Female', '1985-07-22', '01022222222', 'Alexandria, Egypt',  'sarah.m@email.com',     'Allergic to penicillin'),
('Ali',    'Hassan',   'Male',   '1978-11-05', '01033333333', 'Giza, Egypt',        'ali.h@email.com',       'Hypertension'),
('Mariam', 'Said',     'Female', '1995-01-30', '01044444444', 'Cairo, Egypt',       'mariam.s@email.com',    NULL),
('Karim',  'Ibrahim',  'Male',   '2000-06-18', '01055555555', 'Mansoura, Egypt',    'karim.i@email.com',     'Diabetes Type 2'),
('Nour',   'Ahmed',    'Female', '1992-09-12', '01066666666', 'Aswan, Egypt',       'nour.a@email.com',      NULL);
GO

-- ── Appointments ─────────────────────────────────────────────
INSERT INTO Appointment (Patient_ID, Doctor_ID, AppointmentDate, Appointment_Time, Status, Reason) VALUES
(1, 1, CAST(GETDATE() AS DATE),                    '09:00 AM', 'Confirmed',  'Routine cleaning'),
(2, 2, CAST(GETDATE() AS DATE),                    '10:30 AM', 'Scheduled',  'Braces consultation'),
(3, 1, CAST(GETDATE() AS DATE),                    '02:00 PM', 'Confirmed',  'Toothache'),
(4, 4, CAST(GETDATE() AS DATE),                    '04:00 PM', 'Scheduled',  'Checkup'),
(5, 3, DATEADD(DAY, -2, CAST(GETDATE() AS DATE)),  '11:00 AM', 'Completed',  'Extraction'),
(6, 1, DATEADD(DAY, -5, CAST(GETDATE() AS DATE)),  '09:30 AM', 'Completed',  'Filling'),
(1, 2, DATEADD(DAY,  3, CAST(GETDATE() AS DATE)),  '01:00 PM', 'Scheduled',  'Follow-up');
GO

-- ── Visits ───────────────────────────────────────────────────
INSERT INTO Visit (Appointment_ID, Diagnosis, Notes, Visit_Date) VALUES
(5, 'Impacted wisdom tooth', 'Surgical extraction performed under local anesthesia', DATEADD(DAY, -2, CAST(GETDATE() AS DATE))),
(6, 'Dental caries (moderate)', 'Composite filling placed on tooth #16',             DATEADD(DAY, -5, CAST(GETDATE() AS DATE)));
GO

-- ── Visit_Treatment ──────────────────────────────────────────
INSERT INTO Visit_Treatment (Visit_ID, Treatment_ID, Quantity) VALUES
(1, 4, 1),   -- Extraction x1
(1, 9, 2),   -- X-Ray x2
(2, 2, 1),   -- Filling x1
(2, 9, 1);   -- X-Ray x1
GO

-- ── Invoices ─────────────────────────────────────────────────
INSERT INTO Invoice (Visit_ID, Total_Amount, Discount, Final_Amount, Status) VALUES
(1, 460.00, 0.00,  460.00, 'Paid'),    -- Extraction + 2 X-Rays
(2, 280.00, 30.00, 250.00, 'Paid');    -- Filling + X-Ray - discount
GO

-- ── Payments ─────────────────────────────────────────────────
INSERT INTO Payment (Invoice_ID, Payment_Date, Amount, Payment_Method) VALUES
(1, DATEADD(DAY, -2, CAST(GETDATE() AS DATE)), 460.00, 'Cash'),
(2, DATEADD(DAY, -5, CAST(GETDATE() AS DATE)), 250.00, 'Card');
GO

PRINT '============================================================';
PRINT '  Seed data inserted successfully!';
PRINT '============================================================';
