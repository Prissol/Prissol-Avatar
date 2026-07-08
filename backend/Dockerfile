FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV PYTHONUNBUFFERED=1

# Railway injects PORT at runtime — bind to 0.0.0.0 on that port
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8091}"]
