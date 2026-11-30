# MagisTutor

A web app for Xavier University students to find peer tutors, instructors and organization tutors, built for ITCC 14.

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

## Email and video calls

Online sessions use Jitsi Meet. A meeting link is created for the tutor when the mode is set to online.

Confirmation emails use EmailJS. Copy `frontend/.env.example` to `frontend/.env` and fill in the service ID, template ID and public key from your EmailJS account. The EmailJS template needs these variables: `to_name`, `to_email`, `title` and `message`. Without the keys the app still works and no emails are sent.
