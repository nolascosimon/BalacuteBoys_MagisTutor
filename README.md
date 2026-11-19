# MagisTutor

A web app for Xavier University students to find peer tutors, instructors and organization tutors.

## Members (Balacute Boys)

- Euan Mercado
- Simon Nolasco
- Joaquin Bonita
- Zacki Balacuit

## Stack

- Frontend: React with Vite
- Backend: Flask with PostgreSQL
- API design: docs/openapi.yaml

## Run the backend

```
cd backend
pip install -r requirements.txt
cp .env.example .env
python run.py
```

The API runs on http://localhost:5000/api/v1. Without a DATABASE_URL it uses a local SQLite file.

Create an admin account:

```
python create_admin.py "Admin Name" admin@xu.edu.ph password123
```

Run the tests:

```
python -m pytest
```

## Run the frontend

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.
