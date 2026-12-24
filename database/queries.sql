USE DentalClinicSystem;
GO

-- 1. All appointments with patient and doctor names
SELECT
    CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
    d.Name AS Doctor_Name,
    a.AppointmentDate,
    a.Appointment_Time,
    a.Status
FROM dbo.Appointment a
JOIN dbo.Patient p ON a.Patient_ID = p.Patient_ID
JOIN dbo.Doctor  d ON a.Doctor_ID  = d.Doctor_ID
ORDER BY a.AppointmentDate, a.Appointment_Time;
GO

-- 2. Number of appointments per doctor
SELECT
    d.Name AS Doctor_Name,
    COUNT(a.Appointment_ID) AS Total_Appointments
FROM dbo.Doctor d
LEFT JOIN dbo.Appointment a ON d.Doctor_ID = a.Doctor_ID
GROUP BY d.Name
ORDER BY Total_Appointments DESC;
GO

-- 3. Total revenue generated per doctor
SELECT
    d.Name AS Doctor_Name,
    ISNULL(SUM(i.Final_Amount), 0) AS Total_Revenue
FROM dbo.Doctor d
LEFT JOIN dbo.Appointment a ON d.Doctor_ID = a.Doctor_ID
LEFT JOIN dbo.Visit v       ON a.Appointment_ID = v.Appointment_ID
LEFT JOIN dbo.Invoice i     ON v.Visit_ID = i.Visit_ID
GROUP BY d.Name
ORDER BY Total_Revenue DESC;
GO

-- 4. Patients with unpaid or partially paid invoices
SELECT
    CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
    i.Invoice_ID,
    i.Final_Amount,
    i.Status
FROM dbo.Patient p
JOIN dbo.Appointment a ON p.Patient_ID = a.Patient_ID
JOIN dbo.Visit v       ON a.Appointment_ID = v.Appointment_ID
JOIN dbo.Invoice i     ON v.Visit_ID = i.Visit_ID
WHERE i.Status IN ('Unpaid', 'Partial')
ORDER BY i.Final_Amount DESC;
GO

-- 5. Most frequently used treatments
SELECT
    t.Treatment_Name,
    SUM(vt.Quantity) AS Usage_Count
FROM dbo.Treatment t
JOIN dbo.Visit_Treatment vt ON t.Treatment_ID = vt.Treatment_ID
GROUP BY t.Treatment_Name
ORDER BY Usage_Count DESC;
GO

-- 6. Total paid and remaining balance per invoice
SELECT
    i.Invoice_ID,
    i.Final_Amount,
    ISNULL(SUM(pay.Amount), 0) AS Paid_Amount,
    i.Final_Amount - ISNULL(SUM(pay.Amount), 0) AS Remaining_Balance,
    i.Status
FROM dbo.Invoice i
LEFT JOIN dbo.Payment pay ON i.Invoice_ID = pay.Invoice_ID
GROUP BY i.Invoice_ID, i.Final_Amount, i.Status
ORDER BY i.Invoice_ID;
GO

-- 7. Appointments not yet completed
SELECT
    CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
    a.AppointmentDate,
    a.Appointment_Time,
    a.Status
FROM dbo.Appointment a
JOIN dbo.Patient p ON a.Patient_ID = p.Patient_ID
WHERE a.Status <> 'Completed'
ORDER BY a.AppointmentDate, a.Appointment_Time;
GO

-- 8. Patient count by city / address
SELECT
    Address,
    COUNT(*) AS Total_Patients
FROM dbo.Patient
WHERE Address IS NOT NULL
GROUP BY Address
ORDER BY Total_Patients DESC;
GO
