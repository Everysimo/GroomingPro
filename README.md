# GroomingPro

Multi-tenant full-stack operations platform for pet grooming salons (**Zampe Felici Toelettatura** / **GroomMe**): real-time interactive calendar, client and pet CRM, dynamic service duration engine, and asynchronous multi-channel notification orchestration across **WhatsApp Business Cloud API (v22.0)**, **WhatsApp Flows (E2EE)**, **Telegram Bot**, and **SMTP Email**.

**Core Stack:** `React 18` · `TypeScript 5.8` · `Zustand 5` · `FullCalendar 6` · `Tailwind CSS 3` · `Flask 3.0` · `SQLAlchemy` · `Flask-SocketIO (Eventlet)` · `PostgreSQL 15` · `Docker Compose`

---

## Core Features & Visual Showcase

### 1. Operational Calendar & Real-Time Notifications

The admin console opens onto a **FullCalendar**-powered weekly, daily, and monthly schedule with color-coded appointments by status and service type, automatic lunch-break (`PAUSA`) and closed-day (`CHIUSO`) blocks, and a live current-time indicator.

![Weekly operational calendar](./Screenshots/Home_Calendar.png)

Every status change (new bookings, updates, or client-initiated cancellations from external channels) is pushed immediately over **WebSocket (`Socket.IO`)** to the in-app notification center and triggers native desktop notifications with custom audio alerts.

<p align="center">
  <img src="./Screenshots/Home_Calendar_Notification.png" alt="Real-time notification center on the calendar" width="72%" />
  &nbsp;&nbsp;
  <img src="./Screenshots/DesktopNotificationWithPersonalizedSounds.png" alt="Native desktop notification" width="24%" />
</p>

---

### 2. Appointment Management, Client CRM & Manual Booking

From the calendar or agenda list view, operators can inspect booking details, transition statuses (`Pending`, `Confirmed`, `Completed`, `Cancelled`), review operational notes, and manually resend confirmations or reminders.

<p align="center">
  <img src="./Screenshots/Booking_Info.png" alt="Booking details modal with quick actions" width="49%" />
  &nbsp;
  <img src="./Screenshots/Booking_List.png" alt="Appointments list with status filters and search" width="49%" />
</p>

The **Client CRM** manages customer records with automatic segmentation (`VIP`, `Regular`, `Active`, `New`), linked multi-pet profiles, and one-click WhatsApp chat links. Manual booking creation uses a 3-step wizard that dynamically computes total estimated duration from service, pet size, and coat type (**Time Matrix**).

<p align="center">
  <img src="./Screenshots/Clients_list.png" alt="Client and pet profile management" width="49%" />
  &nbsp;
  <img src="./Screenshots/Manal_EntryBooking.png" alt="3-step manual booking wizard" width="49%" />
</p>

---

### 3. Automation Engine & Channel Configuration

The **Automatic Messages** dashboard provides full visibility into the outbound delivery queue (`Queued`, `Sent`, `Failed`), scheduler rule execution status (`booking_created`, `booking_updated`, `booking_cancelled`, `booking_reminder`), manual batch triggering, and live test message dispatch.

<p align="center">
  <img src="./Screenshots/Automatic_Messages_Configuration.png" alt="Automatic messages queue dashboard and scheduler status" width="49%" />
  &nbsp;
  <img src="./Screenshots/Messages_Ruels.png" alt="Message rules configuration and variable templates" width="49%" />
</p>

Each tenant can customize store branding, logo, contact details, and selectively toggle active communication channels (`WhatsApp`, `Telegram`, `SMS`).

![Store and communication channel configuration](./Screenshots/Shop_And_Messages_App_Configuration.png)

---

### 4. Mobile Client Experience (WhatsApp Business & Telegram)

Clients receive interactive confirmations, updates, and reminders directly on **WhatsApp** (with Quick-Reply buttons and **WhatsApp Flows** to confirm or cancel) or on **Telegram** (with inline `✅ Confirm` / `❌ Cancel` keyboards), syncing booking status back to the calendar in real time.

<table align="center">
  <tr>
    <td align="center"><strong>WhatsApp Business (Templates &amp; Flow)</strong></td>
    <td align="center"><strong>Telegram Bot (Inline Keyboard)</strong></td>
  </tr>
  <tr>
    <td align="center"><img src="./Screenshots/Whatsapp.jpeg" alt="Interactive WhatsApp Business notifications" width="300" /></td>
    <td align="center"><img src="./Screenshots/Telegram.jpeg" alt="Interactive Telegram Bot notifications" width="300" /></td>
  </tr>
</table>

---

## Architecture & Data Flow

```mermaid
flowchart LR
    UI["React SPA (Vite + Zustand + FullCalendar)"] <-->|"REST API + JWT + Socket.IO"| API["Flask 3.0 + Eventlet"]
    API <--> DB[("PostgreSQL 15 / SQLite")]
    API -->|"Trigger / Webhook"| WA_FLOW["FlowService + SecurityManager (RSA-OAEP + AES-GCM)"]
    WA_FLOW <-->|"E2EE Payload"| META["Meta WhatsApp Cloud API v22.0"]

    WORKER["Background Worker (worker.py / scheduler.py)"] -->|"Atomic lock pending -> processing"| DB
    WORKER -->|"Templates & Retry Backoff"| META
    WORKER -->|"Inline Keyboards"| TG["Telegram Bot API"]
    WORKER -->|"Async Thread + Port Fallback"| SMTP["SMTP Server (587 / 465)"]
    API -->|"booking.cancelled + X-Webhook-Secret"| HOOKS["Outbound Webhooks"]
```

---

## Integrations & Technical Design

### WhatsApp Business Cloud API (v22.0) & Resilient Queue (`app/services/whatsapp_service.py`)
- **Graph API v22.0**: Sends structured templates (`booking_created`, `booking_updated`, `booking_cancelled`, `booking_reminder`, `booking_reminder_flow`) with dynamic credential resolution from `GlobalSettings` in the database (falling back to `.env`).
- **Phone Normalization & Webhooks**: Normalizes Italian phone numbers (`clean_phone_number`) and processes inbound Meta webhooks, including `button_reply`, `nfm_reply`, and `smb_message_echoes` (coexistence mode).
- **DB-Backed Queue with Atomic Locking & Exponential Backoff**: Outbound messages are persisted in `auto_message_sends` (`AutoMessageSend`) and claimed by the worker via an atomic `pending -> processing` transition to prevent duplicate sends. Transient failures retry up to **3 times** with exponential backoff (`60 * 5**(retry_count - 1)` seconds), while permanent Meta errors (e.g., `131030`, `131026`) short-circuit retries immediately. Every delivery attempt is audited in `CommunicationLog`.

### End-to-End Encrypted WhatsApp Flows (`app/services/flow_service.py`, `app/utils/security.py`)
- The **WhatsApp Flows** endpoint implements Meta's bidirectional E2EE protocol:
  1. Decrypts the symmetric `encrypted_aes_key` using the server's **RSA-OAEP** private key (`SHA-256` MGF1 and hash).
  2. Decrypts the request payload using **AES-GCM**.
  3. Executes the Flow state machine (`INIT`, `ping`, `complete`, and `data_exchange` for customer lookup, pet selection/creation, treatment selection, availability checks, and booking confirmation).
  4. Encrypts the `text/plain` Base64 response with **AES-GCM** using the bitwise-inverted request IV (`b ^ 0xFF`).

### Telegram Bot API (`app/services/telegram_service.py`)
- Webhook-driven integration (`setWebhook`, `sendMessage`, `answerCallbackQuery`) using a configurable bot token.
- **Automatic Opt-In**: `/start <phone>` links a Telegram chat to a customer record via last-10-digit phone matching.
- **Inline Actions**: HTML notifications embed `confirm_{id}` and `cancel_{id}` callback buttons that update booking status through `BookingService` and broadcast real-time alerts to the admin dashboard.

### Async SMTP Email & Failover (`app/services/email_service.py`)
- Non-blocking dispatch on dedicated `threading.Thread` workers rendering **Jinja2** HTML templates (GDPR account deletion codes, password resets, daily batch reports).
- Supports **STARTTLS (587)** and **SMTP_SSL (465)** with automatic port fallback, 3 retry attempts with backoff, and failure escalation to `CommunicationLog`, an in-app `Notification`, and an optional WhatsApp alert to `SYSTEM_ADMIN_PHONE`.

### Real-Time Events, Outbound Webhooks & Background Worker
- **Real-Time Notifications (`app/services/notification_service.py`)**: Persists `Notification` records and broadcasts `new_notification` events over `Flask-SocketIO` (`eventlet`) to the React frontend.
- **Outbound Webhooks (`app/services/webhook_service.py`)**: Asynchronous `booking.cancelled` webhook dispatcher to registered `WebhookSubscription` endpoints, signed with the `X-Webhook-Secret` header.
- **Worker & Scheduler (`worker.py`, `app/scheduler.py`)**: Standalone worker loop (or daemon thread) polling the message queue every second alongside scheduled jobs: auto-completing past bookings, evaluating DB-driven `AutomationRule` records, and running the 10:00 AM (`Europe/Rome`) daily batch job guarded by an idempotent `SchedulerLog` DB lock.
- **Multi-Channel Routing & SMS**: `WhatsAppService.get_target_channels` routes messages according to `customer.preferred_channel` and store channel toggles; `SmsService` (`app/services/sms_service.py`) is implemented as an architectural stub ready for a live SMS provider.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript 5.8, Vite 6, Zustand 5, React Router 7, Tailwind CSS 3, Headless UI, FullCalendar 6, Axios, Socket.IO Client, Vitest + React Testing Library |
| **Backend** | Python, Flask 3.0, SQLAlchemy, Flask-Migrate (Alembic), Flask-JWT-Extended, Flask-Limiter, Flask-SocketIO (Eventlet), Gunicorn, Cryptography (RSA-OAEP / AES-GCM) |
| **Database & Infra** | PostgreSQL 15 (Docker / production), SQLite (local dev & tests), Docker & Docker Compose |

---

## Local Setup & Tests

### Quick Start with Docker Compose

```bash
cp .env.example .env
# Configure DATABASE_URL, SECRET_KEY, JWT_SECRET_KEY, and Meta/SMTP variables in .env
# Ensure private.pem is present at the repo root for the WhatsApp Flows endpoint

docker compose up --build
```

The Flask API is exposed on `http://localhost:5000` and PostgreSQL 15 on port `5433`.

### Manual Development Setup (Backend + Worker + Frontend)

```bash
# 1. Backend API
python -m venv .venv
source .venv/bin/activate  # on Windows: .venv\Scripts\activate
pip install -r requirements.txt
flask db upgrade
python run.py

# 2. Background Worker (in a second terminal)
python worker.py

# 3. Frontend SPA (in a third terminal)
cd frontend
npm install
npm run dev
```

### Test Suites

- **Backend (`tests/` — 20 `unittest` suites)**:
  ```bash
  python -m unittest discover -s tests
  ```
- **Frontend (`frontend/src/` — 4 Vitest + Testing Library suites)**:
  ```bash
  cd frontend
  npx vitest run
  ```
