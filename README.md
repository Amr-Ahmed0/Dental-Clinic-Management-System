# 🦷 Dental Clinic Management System

> **Full-Stack clinic management platform built with Express.js, SQL Server, and Vanilla JavaScript**

A scalable solution designed to simplify and automate dental clinic operations — from patient records to billing and analytics.

---

## 📌 Overview

This system helps clinics manage daily operations efficiently through:

- 👤 **Patient & Doctor Management**  
- 📅 **Appointment Scheduling**  
- 🦷 **Treatment Tracking**  
- 💰 **Billing & Payment System**  
- 📊 **Real-Time Dashboard & Insights**  

---

## 📁 Project Structure

```
dental-clinic/
├── src/                        ← Backend (Node.js / Express)
│   ├── server.js               ← Entry point
│   ├── app.js                  ← Express app config
│   ├── config/
│   │   └── db.js               ← SQL Server connection pool
│   ├── routes/
│   │   ├── index.js            ← Route aggregator
│   │   ├── patients.routes.js
│   │   ├── doctors.routes.js
│   │   ├── appointments.routes.js
│   │   ├── treatments.routes.js
│   │   ├── visits.routes.js
│   │   ├── invoices.routes.js
│   │   ├── payments.routes.js
│   │   └── dashboard.routes.js
│   └── middleware/
│       └── errorHandler.js
├── Frontend/                   ← Frontend (HTML / CSS / JS)
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── script.js
├── Database/
│   ├── schema.sql              ← Creates all tables
│   ├── seed.sql                ← Sample data
│   ├── migration_auth_and_payment_notes.sql
│   └── Querys.sql
│
├── package.json
├── package-lock.json
├── .env
└── .gitignore
```
---


## 🔌 API Endpoints Reference

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| GET | `/dashboard/stats` | Overview counts + revenue |
| GET | `/dashboard/today-appointments` | Today's appointments |
| GET | `/dashboard/appointments-with-names` | All appointments with names |
| GET / POST | `/patients` | List / Create patients |
| GET / PUT / DELETE | `/patients/:id` | Get / Update / Delete patient |
| GET / POST | `/doctors` | List / Create doctors |
| GET / PUT / DELETE | `/doctors/:id` | Get / Update / Delete doctor |
| GET / POST | `/appointments` | List / Create appointments |
| GET / PUT / DELETE | `/appointments/:id` | Get / Update / Delete appointment |
| GET / POST | `/treatments` | List / Create treatments |
| GET / PUT / DELETE | `/treatments/:id` | Get / Update / Delete treatment |
| GET / POST | `/visits` | List / Create visits |
| GET | `/visits/:id` | Get visit details |
| GET / POST | `/visits/:id/treatments` | Treatments for a visit |
| GET / POST | `/invoices` | List / Create invoices |
| GET / PUT / DELETE | `/invoices/:id` | Get / Update / Delete invoice |
| GET / POST | `/payments` | List / Create payments |
| GET | `/payments/:id` | Get payment details |



---


## 🚀 Getting Started

Follow these steps to set up and run the project locally:

---

### 📥 1. Clone the repository

```bash
git clone https://github.com/Amr-Ahmed0/Dental-Clinic-Management-System.git
cd Dental-Clinic-Management-System

npm install

PORT=5000
DB_SERVER=localhost
DB_NAME=MedicalSystem
DB_USER=your_username
DB_PASSWORD=your_password

npm start

http://localhost:5000
```

