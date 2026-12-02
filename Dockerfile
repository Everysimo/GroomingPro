FROM python:3.10-slim

# Imposta la directory di lavoro
WORKDIR /app

# Installa le dipendenze di sistema necessarie per psycopg2 (PostgreSQL)
RUN apt-get update && apt-get install -y \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copia i requirements e installa le dipendenze Python
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copia il codice dell'applicazione
COPY app/ app/
COPY migrations/ migrations/
COPY config.py .
COPY run.py .
COPY worker.py .
COPY start.sh .
COPY fix_migration_state.py .
COPY seed_db.py .

# Espone la porta 5000
EXPOSE 5000

# Rendi eseguibile lo script di avvio
RUN sed -i 's/\r$//' start.sh && chmod +x start.sh

# Comando di avvio
CMD ["./start.sh"]
