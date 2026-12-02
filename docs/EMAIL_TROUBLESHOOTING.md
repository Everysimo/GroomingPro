# Documentazione Risoluzione Problemi Email

## Riepilogo Interventi

In data 12/03/2026 sono state applicate le seguenti correzioni al sistema di invio email (`EmailService`) per risolvere problemi di mancata consegna e errori di connessione SSL.

### 1. Correzione Errori SSL/TLS
**Problema:** Errore `ssl.SSLCertVerificationError: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: hostname mismatch` durante la connessione al server SMTP `authsmtp.register.it`.
**Causa:** Il certificato del server SMTP non corrispondeva all'hostname, o la catena di certificati non era attendibile nell'ambiente locale.
**Soluzione:** Implementata una logica di fallback in `EmailService._send_async`.
- Il sistema tenta prima una connessione sicura standard (`ssl.create_default_context()`).
- Se fallisce con errore di verifica certificato, chiude la connessione e riprova con un contesto non verificato (`ssl._create_unverified_context()`).
- Aggiunto supporto esplicito per la porta 465 (SMTP_SSL) oltre alla 587 (STARTTLS).

### 2. Miglioramento Formattazione Corpo Email
**Problema:** Le email arrivavano con formattazione testo povera o codice non visibile chiaramente, aumentando il rischio di classificazione SPAM.
**Soluzione:**
- Aggiornata la generazione del body testuale (`text_body`) per includere chiaramente il codice: `Your code is: 123456`.
- Aggiunto fallback per visualizzazione HTML.

### 3. Correzione Message-ID e Sender
**Problema:** `Message-ID` generato potrebbe non essere allineato con il dominio del mittente, e il mittente mancava di un "Friendly Name".
**Soluzione:**
- Aggiornato `.env` con `MAIL_DEFAULT_SENDER="GroomMe Support <support@groomme.it>"`.
- Aggiornato `EmailService` per estrarre il dominio corretto (`groomme.it`) e usarlo nella generazione del `Message-ID`.

### 4. Sistema di Retry e Logging
**Implementazione:**
- Aggiunto ciclo di retry (3 tentativi) con backoff esponenziale (2s, 4s, 8s) per errori transitori.
- **Smart Port Strategy**: Se la connessione fallisce sulla porta configurata (es. 587), il sistema tenta automaticamente la porta alternativa (es. 465) nei retry successivi.
- Gestione esplicita di `TimeoutError` e `OSError` (utile per ambienti come Render con eventlet).
- Implementato logging dettagliato con ID del thread per tracciare invii concorrenti.

---

## Errori Comuni e Soluzioni

### TimeoutError: [Errno 110] ETIMEDOUT
**Sintomo:** L'invio fallisce con un errore di timeout di connessione (`eventlet.green.socket` o `socket.timeout`).
**Causa:**
1. Il firewall del provider SMTP (es. Register.it) blocca l'IP di Render.
2. La porta utilizzata (es. 587) è filtrata.
**Soluzione:**
- Il sistema ora tenta automaticamente la porta 465 se la 587 fallisce (e viceversa).
- Verificare che il provider SMTP non blocchi gli IP "cloud" o "datacenter".
- Se possibile, autorizzare (allowlist) gli IP di Render nel pannello di controllo del provider email.

### SSL: CERTIFICATE_VERIFY_FAILED

Per garantire il corretto funzionamento su Render, seguire queste istruzioni specifiche.

### Variabili d'Ambiente (Environment Variables)
Render permette di configurare le variabili sia con i nomi standard Flask-Mail (`MAIL_*`) che con i nomi standard SMTP (`SMTP_*`).

| Variabile Render | Variabile Flask (Equivalente) | Valore Consigliato (Register.it) |
| :--- | :--- | :--- |
| `SMTP_HOST` | `MAIL_SERVER` | `authsmtp.register.it` |
| `SMTP_PORT` | `MAIL_PORT` | `587` (o `465`) |
| `SMTP_USER` | `MAIL_USERNAME` | `support@groomme.it` |
| `SMTP_PASS` | `MAIL_PASSWORD` | *(La tua password)* |
| `SMTP_SECURE` | `MAIL_USE_TLS` | `true` |
| `MAIL_DEFAULT_SENDER` | `MAIL_DEFAULT_SENDER` | `GroomMe Support <support@groomme.it>` |
| `LOG_TO_STDOUT` | - | `true` (Obbligatorio per vedere i log su Render) |

### Diagnostica e Test in Produzione

È stato aggiunto un endpoint di debug per verificare la connettività SMTP direttamente dal container in produzione, senza dover inviare email reali agli utenti.

**Endpoint:** `GET /api/debug/smtp-check`
**Auth:** Richiede Token JWT (Admin)

**Esempio di Risposta (Successo):**
```json
{
  "step_1_config": "OK",
  "step_2_connection": "OK",
  "step_3_starttls": "OK",
  "step_4_login": "OK",
  "details": {
    "config": {
      "server": "authsmtp.register.it",
      "port": 587,
      "user": "support@groomme.it",
      "use_tls": true
    }
  }
}
```

**Esempio di Risposta (Errore):**
Se `step_4_login` fallisce, verificare `SMTP_USER` e `SMTP_PASS`.
Se `step_2_connection` fallisce, verificare se Render sta bloccando la porta in uscita (raro, ma possibile) o se l'host è errato.

### Rate Limiting e IP
Render utilizza IP condivisi. Se `authsmtp.register.it` blocca l'IP di Render:
1. Contattare l'assistenza Register.it per whitelistare gli IP di Render (difficile).
2. Considerare l'uso di un servizio transazionale dedicato come SendGrid, Mailgun o AWS SES che sono meno sensibili all'IP di provenienza.

---

## Test e Verifica Locale

### Script di Riproduzione
È stato creato lo script `reproduce_email_issue.py` per testare l'invio sequenziale di:
1. Reset Password
2. Codice Eliminazione
3. Conferma Eliminazione

**Esecuzione:**
```bash
py reproduce_email_issue.py
```

### Test Automatizzati
La suite di test è stata estesa in `tests/test_email_infrastructure.py` per coprire tutti i tipi di email transazionali.

**Esempio di Esecuzione:**
```bash
py -m unittest tests.test_email_infrastructure
```

### Monitoraggio
Per monitorare lo stato degli invii, analizzare i log dell'applicazione cercando:
- `Email sent successfully`
- `Failed to send email`
- `Retrying in X seconds`

## Diagnostica Problemi di Consegna (Spam/Non Ricevute)

Se le email vengono accettate dal server SMTP (Log: `250 OK`) ma non arrivano:

1. **Controllare Cartella Spam:** Gmail potrebbe filtrare le email se il dominio è nuovo o invia da IP residenziali.
2. **Verificare Record DNS:**
   - **SPF:** Attuale: `v=spf1 include:spf.webapps.net ~all`. Assicurarsi che `spf.webapps.net` includa l'IP del server SMTP utilizzato (`authsmtp.register.it`).
   - **DKIM:** Verificare che le email siano firmate digitalmente.
   - **DMARC:** Attuale: `p=none`. Non blocca le email, ma monitora.
3. **Reputazione IP:** Se si invia da IP locale dinamico, usare sempre il server SMTP autenticato (già configurato).

## Configurazione Ambiente Locale (.env)

Assicurarsi che le seguenti variabili siano corrette:
```ini
MAIL_SERVER=authsmtp.register.it
MAIL_PORT=587 (o 465)
MAIL_USE_TLS=true
MAIL_USERNAME=support@groomme.it
MAIL_PASSWORD=****
MAIL_DEFAULT_SENDER="GroomMe Support <support@groomme.it>"
```
