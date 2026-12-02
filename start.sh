#!/usr/bin/env bash
# exit on error
set -o errexit

# Default to prod if APP_ENV is not set
export APP_ENV=${APP_ENV:-prod}
export FLASK_APP=run.py
echo "🚀 Starting in ${APP_ENV} mode..."

echo "Checking Database State..."
python fix_migration_state.py

echo "Running Database Migrations..."
flask db upgrade

echo "Seeding Database..."
python seed_db.py

echo "Starting Worker Process..."
python -u worker.py &

echo "Starting Gunicorn..."
# Use PORT env var if set, otherwise default to 5000
PORT="${PORT:-5000}"
# Disable internal scheduler in Gunicorn since we have a dedicated worker
export SCHEDULER_ENABLED=false
gunicorn --worker-class eventlet -w 1 --bind 0.0.0.0:$PORT run:app

