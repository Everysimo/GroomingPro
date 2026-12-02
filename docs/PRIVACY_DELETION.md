# Sistema di Gestione Eliminazione Dati (GDPR & Facebook Compliance)

## Panoramica
Il sistema implementa un flusso completo per la gestione delle richieste di eliminazione dei dati personali ("Diritto all'oblio"), conforme al GDPR e ai requisiti della piattaforma Facebook Developers.

## 1. Architettura

### 1.1 Modello Dati (`DeletionRequest`)
La tabella `deletion_requests` traccia il ciclo di vita di ogni richiesta.
- **id**: UUID univoco (Ticket ID).
- **user_id**: Riferimento all'Admin (nullable per permettere la conservazione del log dopo l'eliminazione dell'utente).
- **user_identifier**: Email o identificativo persistente per audit.
- **status**: `pending` (in attesa di conferma), `confirmed` (confermato dall'utente), `processing`, `completed`, `failed`.
- **confirmation_code**: Codice a 6 cifre per la verifica in due passaggi (2FA via Email).

### 1.2 Servizi Backend
- **PrivacyService**: Gestisce la logica di business.
  - `initiate_deletion_request(user_id)`: Genera il codice e invia l'email.
  - `confirm_deletion(request_id, code)`: Verifica il codice e avvia il processo.
  - `process_deletion(request_id)`: Esegue la cancellazione fisica o logica dei dati.
- **EmailService**: Gestisce l'invio delle notifiche (Codice di conferma e Conferma finale). *Attualmente implementato come Mock (log su console).*

### 1.3 API Endpoints
Prefisso: `/api/privacy`

| Metodo | Endpoint | Descrizione | Auth Richiesta |
|--------|----------|-------------|----------------|
| GET | `/my-data` | Restituisce i dati dell'utente in formato JSON. | Sì (JWT) |
| POST | `/delete-request` | Avvia la procedura e invia il codice email. | Sì (JWT) |
| POST | `/delete-confirm` | Conferma la richiesta con il codice e cancella i dati. | Sì (JWT) |
| GET | `/status/<ticket_id>` | Verifica lo stato della richiesta (Pubblico/Audit). | No |

## 2. Frontend

### 2.1 Dashboard Privacy (`/settings` -> Privacy Tab)
Permette all'utente autenticato di:
1.  **Visualizzare i propri dati**: JSON/Tabella dei dati memorizzati.
2.  **Richiedere l'eliminazione**: Pulsante "Zona Pericolo".
3.  **Confermare**: Input per il codice ricevuto via email.

### 2.2 Pagina Istruzioni Pubblica (`/privacy/data-deletion`)
Pagina statica accessibile pubblicamente che spiega come richiedere la cancellazione dei dati.
- **URL**: `https://<tuo-dominio>/privacy/data-deletion`
- **Utilizzo**: Da inserire nel campo "Data Deletion Instructions URL" nelle impostazioni dell'App Facebook.

## 3. Logica di Eliminazione
L'eliminazione dell'account Admin comporta la rimozione a cascata di:
- Profilo Admin.
- Impostazioni del Negozio (`StoreSettings`).
- Prenotazioni associate (`Bookings`).
- Relazioni (Log, Servizi prenotati, ecc.).

**Nota:** I clienti (`Customers`) e gli animali (`Animals`) non direttamente collegati all'Admin tramite FK (se globali) potrebbero rimanere orfani a seconda della configurazione multi-tenant. Nel modello attuale (Single Tenant concettuale), l'eliminazione dell'Admin rende l'applicazione "vuota" per quel contesto.

## 4. Verifica e Compliance
- **Verifica in 2 passaggi**: Garantita dall'invio del codice via email.
- **Notifiche**: L'utente riceve conferma via email al completamento.
- **Audit**: La richiesta rimane nel DB con `status='completed'` e `user_identifier` per dimostrare l'avvenuta cancellazione in caso di controlli legali.

## 5. Prossimi Passi (Opzionali)
- Implementare `EmailService` con un provider SMTP reale (es. SendGrid, AWS SES).
- Implementare il parsing del `signed_request` di Facebook se si abilita il "Facebook Login" e si vuole supportare la Callback automatica server-to-server.
