# Dental Clinic Database System

An academic relational database project designed in **Microsoft SQL Server** to model dental clinic operations: patients, doctors, appointments, visits, treatments, invoices, and payments.

## Why This Design

Clinic records, visits, and billing quickly become inconsistent without strict relational rules. This schema enforces primary keys, foreign keys, unique 1:1 links (`Appointment → Visit → Invoice`), a many-to-many junction table (`Visit_Treatment`), and check constraints directly at the database level.

## ER Diagram

![Dental Clinic ER Diagram](database/diagrams/er-diagram.png)

## Relational Schema

![Dental Clinic Schema Diagram](database/diagrams/schema-diagram.png)

| Table | Purpose |
|-------|---------|
| `dbo.Patient` | Patient records and medical history |
| `dbo.Doctor` | Doctor profiles, specialties, and working hours |
| `dbo.Treatment` | Available treatments and pricing |
| `dbo.Appointment` | Scheduled appointments (`DATE` + `TIME`, status check) |
| `dbo.Visit` | One visit per appointment (`UNIQUE` FK) |
| `dbo.Visit_Treatment` | Junction table linking visits and treatments (`M:N`) |
| `dbo.Invoice` | One invoice per visit with non-negative amount checks |
| `dbo.Payment` | Payments linked to invoices with payment method constraints |

## How to Run (MS SQL Server)

Run the scripts in order using SQL Server Management Studio (SSMS) or `sqlcmd`:

1. `database/schema.sql` — creates the `DentalClinicSystem` database, tables, and constraints.
2. `database/seed.sql` — inserts sample rows safely (`IF NOT EXISTS`).
3. `database/queries.sql` — runs analytical `JOIN` and `GROUP BY` queries aligned with the schema.

## Project Structure

```text
database/
  schema.sql
  seed.sql
  queries.sql
  diagrams/
    er-diagram.png
    schema-diagram.png
```
