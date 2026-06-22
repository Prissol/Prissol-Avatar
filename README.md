# AI Smart Kiosk

A modern touch-screen self-service ordering kiosk demo for a pizza restaurant. Built with **Next.js 15**, **FastAPI**, and a rule-based AI checkout engine that suggests add-ons only when the customer proceeds to checkout.

## Features

- Browse menu by category (Pizzas, Sides, Drinks, Desserts)
- Add, remove, and adjust item quantities — **no AI interruptions while browsing**
- Live cart with subtotal, tax, and grand total
- AI-powered checkout suggestions (max 3 add-ons) triggered only on checkout
- Domino's-inspired premium kiosk UI with animations
- Responsive layout for desktop, tablet, and fullscreen kiosk

## Project Structure

```
prissolavatar/
├── backend/
│   ├── data/menu.json
│   ├── models/schemas.py
│   ├── services/checkout_ai.py
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── context/
│       ├── lib/
│       └── types/
└── README.md
```

## Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.10+

## Backend Setup

**Windows recommended command:**

```powershell
.\scripts\start-backend.ps1
```

This script uses `backend\.venv\Scripts\python.exe` so Windows does not accidentally use a broken/global Python install.

Manual backend command:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn main:app --port 8091
```

API runs at **http://localhost:8091**

### Free Local Llama Assistant

This project uses a hybrid AI design:

- Rules run first for fast kiosk actions: add to cart, remove item, show category, cart total, price/menu lookup, and checkout.
- Ollama/Llama is used only for natural conversation, Roman Urdu/Urdu understanding, recommendations, unclear requests, missing details, and fallback answers.
- The model is not continuously trained during customer chats. Instead, each request includes the project menu, current cart, session memory, and the assistant system prompt.
- If Ollama is unavailable, slow, or returns invalid output, the backend falls back to the existing rules.

Install and prepare Ollama:

```powershell
winget install Ollama.Ollama
ollama pull llama3.2:3b
```

Backend `.env` for free local Llama:

```env
USE_LLM=true
LLM_PROVIDER=ollama
LLM_MODEL=llama3.2:3b
LLM_BASE_URL=http://localhost:11434/v1
LLM_TIMEOUT_SECONDS=8
LLM_MAX_TOKENS=180
GROQ_API_KEY=
```

Start the backend, then confirm:

```powershell
.\scripts\start-backend.ps1
curl http://127.0.0.1:8091/health
```

Expected health includes:

```json
{
  "ai_engine": "ollama"
}
```

Optional Modelfile:

```powershell
cd backend
ollama create prissol-jarvis -f Modelfile
```

Then set:

```env
LLM_MODEL=prissol-jarvis
```

The Modelfile is not real fine-tuning. It only packages system instructions; the live menu, cart, and session memory still come from the app on each request.

### API Endpoints

| Method | Endpoint    | Description                    |
|--------|-------------|--------------------------------|
| GET    | `/menu`     | Returns full menu from JSON    |
| POST   | `/checkout` | Analyzes cart, returns suggestions |
| GET    | `/health`   | Health check                   |

### Checkout AI Rules

- Pizza-only cart → suggest drink + side
- Drink in cart → suggest side
- Side in cart → suggest dessert
- Never suggest items already in cart
- Maximum 3 suggestions

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

App runs at **http://localhost:3000**

## Deployment

Deploy the full repository to GitHub, then connect each folder to the right hosting service.

### Backend on Railway

1. Create a new Railway project from the GitHub repository.
2. Set the Railway service root directory to `backend`.
3. Railway will use `backend/railway.json` and run:

```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

4. Add Railway environment variables.

Reliable live demo mode:

```env
USE_LLM=false
CORS_ALLOW_ALL=true
```

Optional cloud Llama mode with Groq:

```env
USE_LLM=true
LLM_PROVIDER=groq
GROQ_API_KEY=your_groq_key
LLM_MODEL=llama-3.1-8b-instant
LLM_TIMEOUT_SECONDS=8
LLM_MAX_TOKENS=180
CORS_ALLOW_ALL=true
```

5. After deploy, open:

```text
https://your-railway-backend-url.up.railway.app/health
```

Local Ollama runs on your laptop and is not automatically available inside Railway. For production, use rules-only first or use a cloud LLM provider such as Groq.

### Frontend on Vercel

1. Import the same GitHub repository in Vercel.
2. Open **Settings → Build and Deployment → Root Directory**.
3. Change `./` to `frontend` and click **Save**. This step is required for this monorepo.
4. Add this environment variable:

```env
NEXT_PUBLIC_API_URL=https://your-railway-backend-url.up.railway.app
```

4. Deploy and test:

```text
https://your-vercel-app.vercel.app/api/health
```

That health route should proxy to Railway and return the backend AI status.

## Customer Flow

1. Customer browses the menu freely
2. Items are added to the live cart
3. Customer taps **Proceed To Checkout**
4. Frontend sends cart to `POST /checkout`
5. Backend returns up to 3 AI suggestions
6. Modal opens: **Complete Your Meal**
7. Customer can add suggestions or skip
8. Final confirmation page with order summary

## Environment Variables

| Variable               | Default                  | Description        |
|------------------------|--------------------------|--------------------|
| `NEXT_PUBLIC_API_URL`  | `http://localhost:8091`  | FastAPI backend URL |

## Tech Stack

| Layer      | Technology                          |
|------------|-------------------------------------|
| Frontend   | Next.js 15, TypeScript, Tailwind CSS, Shadcn UI |
| Backend    | FastAPI, Python, Pydantic           |
| State      | React Context                       |
| Data       | Static `menu.json`                  |
| API        | REST                                |

## License

Demo project for educational purposes.
