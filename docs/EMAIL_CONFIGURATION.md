# Configurazione Email per GroomMe

Il sistema utilizza il servizio SMTP standard per inviare email transazionali (reset password, codici di cancellazione, ecc.).
Non sono richieste dipendenze esterne come Flask-Mail, poiché il sistema utilizza la libreria standard di Python (`smtplib`, `email.mime`) per garantire la massima portabilità e robustezza.

## Configurazione

Per abilitare l'invio di email, aggiungi le seguenti variabili al tuo file `.env` nella root del progetto:

```bash
# Email Configuration (SMTP)
MAIL_SERVER=smtp.gmail.com        # Es. per Gmail
MAIL_PORT=587                     # Porta standard per TLS
MAIL_USE_TLS=true                 # Usa TLS (consigliato)
MAIL_USERNAME=tua-email@gmail.com # Indirizzo email mittente
MAIL_PASSWORD=tua-app-password    # Password specifica per l'app (non la password di login!)
MAIL_DEFAULT_SENDER=tua-email@gmail.com
MAIL_DEBUG=false                  # Imposta a true per vedere i log SMTP dettagliati
```

### Provider Comuni

#### Register.it (Groomme.it)
- **Server**: `authsmtp.register.it`
- **Port**: `465` (SSL) o `587` (TLS)
- **Username**: `support@groomme.it`
- **Password**: La password della casella email.
- **Configurazione .env**:
  ```bash
  MAIL_SERVER=authsmtp.register.it
  MAIL_PORT=465
  MAIL_USE_TLS=true  # Per Register.it su porta 465 potrebbe essere necessario gestire SSL implicito, altrimenti usare 587 con TLS
  MAIL_USERNAME=support@groomme.it
  MAIL_PASSWORD=tua-password-email
  MAIL_DEFAULT_SENDER=support@groomme.it
  ```

#### Gmail
- **Server**: `smtp.gmail.com`
- **Port**: `587`
- **Password**: Devi generare una "App Password" dal tuo account Google (Sicurezza -> Verifica in due passaggi -> Password per le app). Non usare la tua password principale.

#### SendGrid
- **Server**: `smtp.sendgrid.net`
- **Port**: `587`
- **Username**: `apikey` (letterale)
- **Password**: La tua API Key SendGrid.

#### Mailgun
- **Server**: `smtp.mailgun.org`
- **Port**: `587`
- **Username**: `postmaster@tuo-dominio.com`
- **Password**: La tua password SMTP Mailgun.

## Funzionalità Implementate

1.  **Invio Asincrono**: Le email vengono inviate in background (thread separato) per non bloccare l'interfaccia utente durante la richiesta.
2.  **Retry Automatico**: Se il server SMTP è temporaneamente irraggiungibile, il sistema riprova l'invio fino a 3 volte con attesa esponenziale (2s, 4s, 8s).
3.  **Template HTML**: Le email utilizzano template HTML responsive situati in `app/templates/email/`.
4.  **Fallback**: Se la configurazione manca o fallisce definitivamente, il contenuto dell'email viene loggato nella console del server per debug.

## Test e Debug

### Script di Verifica
Esegui lo script `check_email.py` dalla root del progetto per testare la connessione SMTP senza avviare l'intera applicazione:
```bash
python check_email.py
```

### Endpoint API di Test
Puoi inviare una email di test tramite l'API (richiede autenticazione Admin):
- **URL**: `POST /api/debug/test-email`
- **Header**: `Authorization: Bearer <tuo-token>`
- **Body**:
  ```json
  {
    "email": "destinatario@esempio.com"
  }
  ```

## Template Disponibili
- `reset_password.html`: Codice per il recupero password.
- `deletion_code.html`: Codice per la conferma eliminazione account.
- `deletion_confirmed.html`: Conferma avvenuta eliminazione.
- `generic.html`: Template generico per test e comunicazioni semplici.
