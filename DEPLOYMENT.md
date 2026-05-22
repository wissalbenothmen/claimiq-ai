# Deployment — ClaimIQ AI

## Docker Compose

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with production values
docker compose up --build -d
docker compose exec backend python seed_data.py
```

## Manual Deployment

### Backend (Production)
```bash
cd backend
pip install -r requirements.txt
# Set env vars: SECRET_KEY, DATABASE_URL, OPENAI_API_KEY, ALLOWED_ORIGINS
gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8013
```

### Frontend
```bash
cd frontend
npm run build
# Serve dist/ with nginx
```

## Environment Variables
| Variable | Required | Description |
|----------|----------|-------------|
| SECRET_KEY | Yes | JWT secret (64+ hex chars) |
| DATABASE_URL | Yes | DB connection string |
| OPENAI_API_KEY | Yes | For AI fraud analysis and claim narratives |
| ALLOWED_ORIGINS | Yes | CORS origin list (JSON array) |
| AZURE_DI_ENDPOINT | If used | Azure Document Intelligence endpoint |
| AZURE_DI_KEY | If used | Azure Document Intelligence API key |
| AZURE_STORAGE_CONNECTION_STRING | If used | Azure Blob Storage for claim documents |

## Security Checklist
- [ ] Change default admin password
- [ ] Set strong unique SECRET_KEY
- [ ] Restrict ALLOWED_ORIGINS to your domain
- [ ] Enable HTTPS
- [ ] Set AZURE_DI_KEY to a real key (never commit to source control)
- [ ] Review FRAUD_SCORE_THRESHOLD for your risk tolerance
