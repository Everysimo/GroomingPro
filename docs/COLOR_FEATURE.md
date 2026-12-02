# Documentazione Funzionalità Colori Servizi

## Panoramica
Questa funzionalità consente di assegnare un colore specifico a ciascun servizio, migliorando la visualizzazione degli appuntamenti nel calendario. I colori aiutano a distinguere rapidamente i tipi di servizi a colpo d'occhio.

## Guida Utente

### 1. Assegnazione Colore a un Servizio
1. Accedi al pannello di amministrazione.
2. Naviga alla sezione **Servizi**.
3. Clicca su **Aggiungi Servizio** o modifica un servizio esistente (icona matita).
4. Nel modulo, troverai una nuova sezione **Colore Servizio**.
5. Scegli un colore dalla palette predefinita (20 colori armoniosi) oppure inserisci un codice esadecimale personalizzato (es. `#FF5733`).
   - Il sistema verificherà automaticamente il contrasto per garantire la leggibilità.
6. Clicca su **Salva**.

### 2. Visualizzazione nel Calendario
- Gli appuntamenti nel calendario appariranno con il colore assegnato al servizio principale.
- **Bordo Sinistro**: Colore pieno e solido.
- **Sfondo**: Tinta leggera del colore del servizio.
- **Stato**:
  - **Confermato**: Colore di sfondo più intenso, bordo solido.
  - **In Attesa**: Colore di sfondo più trasparente, bordo tratteggiato, opacità ridotta (80%).
- Una **Legenda** sotto il calendario spiega i colori dei servizi e il significato degli stati.

## Documentazione API

### Aggiornamento Colore Servizio
L'aggiornamento del colore avviene tramite l'endpoint esistente di modifica servizio.

**Endpoint**: `PUT /api/services/{id}`
**Auth**: Richiede Token JWT (Admin)

**Body Richiesta (JSON)**:
```json
{
  "name": "Tolettatura Completa",
  "base_duration_minutes": 60,
  "base_price": 45.00,
  "color": "#10b981",  // Nuovo campo colore (Hex 7 caratteri)
  "is_active": true
}
```

**Risposta (200 OK)**:
```json
{
  "id": 1,
  "name": "Tolettatura Completa",
  "description": "...",
  "base_duration_minutes": 60,
  "base_price": 45.0,
  "color": "#10b981",
  "is_active": true,
  "deleted_at": null
}
```

## Note di Rilascio (Admin)
- **Versione**: 1.1.0 - Color Coding Feature
- **Data**: 2026-02-17
- **Modifiche Database**: Nessuna migrazione schema richiesta (campo `color` già esistente).
- **Frontend**: 
  - Nuovo componente `ColorPicker`.
  - Aggiornato `ServiceModal`.
  - Aggiornato `Dashboard` con logica di visualizzazione avanzata e legenda.
- **Sicurezza**: Accesso limitato agli amministratori autenticati.
