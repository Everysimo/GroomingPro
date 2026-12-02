# Configurazione Automazione Messaggi WhatsApp

Il sistema di messaggistica automatizzata è stato migrato da logica hardcoded a una configurazione completamente dinamica basata su database via `AutomationRule`.

## Panoramica
Non esistono più fallback nel codice sorgente. Se una regola non è presente nel database per un determinato trigger (es. `booking_created`), il messaggio **NON** verrà inviato.

## Trigger Disponibili
Il sistema supporta i seguenti trigger:
1. **`booking_created`**: Inviato alla creazione di una prenotazione.
2. **`booking_updated`**: Inviato quando data o orario vengono modificati.
3. **`booking_cancelled`**: Inviato quando lo stato passa a `cancelled`.
4. **`booking_reminder`**: Inviato X minuti prima dell'appuntamento (configurabile).

## Gestione della Configurazione

### Tramite API / Interfaccia Utente
Le regole possono essere create, modificate o disattivate tramite l'endpoint API:
`POST /api/auto-messages/rules`

Body JSON Esempio:
```json
{
  "trigger_type": "booking_reminder",
  "template_name": "my_custom_reminder",
  "trigger_config": {"offset_minutes": 60},
  "is_active": true
}
```

### Tramite Seed (Default / Rollback)
Se la configurazione viene corrotta o cancellata per errore, è possibile ripristinare le regole di default eseguendo lo script di seed.

**Comando di Ripristino:**
```bash
python seed_db.py
```

Questo script verificherà la presenza delle regole per l'admin di default (`admin`) e le creerà se mancanti con i seguenti valori predefiniti:
- `booking_created` -> Template: `booking_created`
- `booking_updated` -> Template: `booking_updated`
- `booking_cancelled` -> Template: `booking_cancelled`
- `booking_reminder` -> Template: `booking_reminder` (Offset: 1440 min / 24 ore)

## Logging e Debug
Ogni tentativo di invio viene tracciato nei log dell'applicazione con prefisso `[WhatsApp]`.
- Se una regola manca, verrà loggato un **WARNING**: `No automation rule found for 'X'. Skipping.`
- Se l'invio fallisce, verrà loggato un **ERROR**.

## Verifica
Per verificare che il sistema funzioni correttamente:
1. Assicurarsi che le regole siano presenti nel DB (`SELECT * FROM automation_rules;`).
2. Controllare che `is_active` sia `1` (True).
3. Verificare i log durante le operazioni di prenotazione.
