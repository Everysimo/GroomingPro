# Integrazione WhatsApp Business API

## Panoramica
Il sistema integra le API di WhatsApp Business per l'invio automatico di notifiche transazionali (conferme, promemoria, cancellazioni). L'integrazione utilizza token permanenti e supporta template predefiniti.

## Configurazione API

### Prerequisiti
1. Account Meta for Developers
2. App Business configurata con prodotto WhatsApp
3. Token d'accesso permanente (o di sistema)
4. ID Account WhatsApp Business (WABA ID)

### Variabili d'Ambiente
Configurare le seguenti variabili nel file `.env` o nel sistema di gestione delle configurazioni:

```
WHATSAPP_ACCESS_TOKEN=tuo_token_permanente
WHATSAPP_BUSINESS_ACCOUNT_ID=tuo_waba_id
WHATSAPP_PHONE_NUMBER_ID=tuo_phone_number_id
```

## Sistema di Invio (Queue & Retry)

Il sistema utilizza una coda interna (`auto_message_sends`) per gestire l'invio dei messaggi in modo asincrono e robusto.

### Funzionamento
1. **Trigger**: Quando avviene un evento (es. creazione prenotazione) o scatta un orario programmato (es. reminder), il messaggio viene accodato con stato `pending`.
2. **Scheduler**: Un job in background controlla periodicamente la coda (ogni 10 secondi).
3. **Processing**: I messaggi vengono inviati tramite l'API di WhatsApp.
4. **Retry**: In caso di fallimento, il sistema riprova fino a 3 volte con backoff esponenziale (1m, 5m, 15m).
5. **Logging**: Ogni tentativo viene registrato sia nella tabella di coda che in `communication_logs`.
6. **Reminders**: I promemoria vengono generati dallo scheduler (`check_daily_reminders`) e inseriti nella coda `auto_message_sends` invece di essere inviati direttamente, garantendo così la gestione dei retry anche per essi.

### Abilitazione Servizio
L'invio può essere abilitato/disabilitato per ogni admin tramite `AutoMessageSettings`.
- Endpoint: `PUT /api/auto-messages/service`
- Body: `{ "enabled": true/false }`

## Template Supportati

### 1. Booking Created (`booking_created`)
Inviato alla creazione di una nuova prenotazione.

**Parametri:**
- `{{nome_cliente}}`: Nome del cliente
- `{{data_prenotazione}}`: Data (DD/MM/YYYY)
- `{{ora_prenotazione}}`: Ora (HH:MM)
- `{{nome_animale}}`: Nome dell'animale o "il tuo amico a 4 zampe"
- `{{servizi_prenotati}}`: Lista servizi
- `{{nome_sede}}`: Nome del negozio

### 2. Booking Updated (`booking_updated`)
Inviato quando data o ora vengono modificati.

**Parametri:**
- `{{nome_cliente}}`
- `{{nuova_data}}`
- `{{nuova_ora}}`
- `{{nome_animale}}`
- `{{servizi_prenotati}}`
- `{{nome_sede}}`

### 3. Booking Cancelled (`booking_cancelled`)
Inviato alla cancellazione.

**Parametri:**
- `{{nome_cliente}}`
- `{{data_prenotazione}}`
- `{{ora_prenotazione}}`
- `{{nome_sede}}`

### 4. Booking Reminder (`booking_reminder`)
Inviato il giorno prima (o secondo configurazione).

**Parametri:**
- `{{nome_cliente}}`
- `{{data_prenotazione}}`
- `{{ora_prenotazione}}`
- `{{servizi_prenotati}}`

## Monitoraggio

I log di invio sono visibili nella dashboard amministrativa sotto "Log Comunicazioni".
Ogni log include:
- Status (sent, failed)
- Timestamp
- ID messaggio esterno (WhatsApp Message ID)
- Dettagli errore (se presente)
