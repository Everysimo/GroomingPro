param (
    [string]$Command,
    [string]$Env = "local"
)

function Show-Usage {
    Write-Host "Utilizzo: .\manage.ps1 [comando] [env]" -ForegroundColor Cyan
    Write-Host "Comandi disponibili:"
    Write-Host "  start         - Avvia il server localmente (python run.py)"
    Write-Host "                  Opzionale: -Env local|dev|prod (default: local)"
    Write-Host "  local         - Avvia l'ambiente LOCAL su Docker"
    Write-Host "  dev           - Avvia l'ambiente DEV su Docker (connette a DB remoto)"
    Write-Host "  prod          - Avvia l'ambiente PROD su Docker (connette a DB remoto)"
    Write-Host "  docker-start  - Avvia Docker (docker-compose up --build)"
    Write-Host "  docker-reset  - Resetta Docker DB (cancella volumi e riavvia)"
    Write-Host "  clean-local   - Cancella il file app.db locale"
    Write-Host "  worker        - Avvia il worker process per i messaggi in background"
}

# Funzione helper per Docker Compose
function Start-Docker {
    param(
        [string]$AppEnv,
        [string]$DbUrl = ""
    )
    Write-Host "[Docker] Avvio Docker in modalita $AppEnv..." -ForegroundColor Green
    $env:APP_ENV = $AppEnv
    
    # Se specificato un DB URL, sovrascrivilo
    if ($DbUrl -ne "") {
        Write-Host "[Link] Utilizzando DATABASE_URL personalizzato..." -ForegroundColor Cyan
        $env:DATABASE_URL = $DbUrl
    } else {
        # Rimuovi l'env var per lasciare che docker-compose usi il default o quello in .env
        Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
    }

    docker-compose up --build
}

switch ($Command) {
    "start" {
        # Questo rimane il metodo "legacy" per eseguire Python su host
        Write-Host "[Start] Avvio server locale (Host Python) in modalita $Env..." -ForegroundColor Green
        $env:APP_ENV = $Env
        python run.py
    }
    "local" {
        # Local Flavor su Docker -> Usa il DB Postgres interno del container
        Start-Docker -AppEnv "local" -DbUrl "postgresql://postgres:password@db:5432/petflow"
    }
    "dev" {
        # Dev Flavor su Docker -> Deve usare il DB remoto.
        # Assumiamo che l'utente abbia DATABASE_URL configurato nel .env o nel sistema per Dev.
        # Ma se vogliamo forzare, dovremmo avere una variabile specifica.
        # Per ora passiamo solo APP_ENV=dev e lasciamo che docker-compose prenda il DATABASE_URL dal contesto (.env)
        Start-Docker -AppEnv "dev"
    }
    "prod" {
        # Prod Flavor su Docker
        Start-Docker -AppEnv "prod"
    }
    "docker-start" {
        Start-Docker -AppEnv "local"
    }
    "docker-reset" {
        Write-Host "[Reset] Reset completo Database Docker..." -ForegroundColor Yellow
        docker-compose down -v
        docker-compose up --build
    }
    "clean-local" {
        if (Test-Path "app_v3.db") {
            Remove-Item "app_v3.db"
            Write-Host "[Clean] File app_v3.db cancellato." -ForegroundColor Green
        } else {
            Write-Host "[Warning] File app_v3.db non trovato, nulla da fare." -ForegroundColor Yellow
        }
    }
    "worker" {
        Write-Host "[Worker] Avvio Worker Process..." -ForegroundColor Green
        $env:APP_ENV = $Env
        python worker.py
    }
    Default {
        Show-Usage
    }
}
