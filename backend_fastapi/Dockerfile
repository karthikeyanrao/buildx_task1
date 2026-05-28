FROM python:3.12-slim

# Set environment options
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Install system dependencies (required for compiling psycopg2 and PostgreSQL drivers)
RUN apk update && apk add --no-cache gcc python3-dev musl-dev postgresql-dev || \
    (apt-get update && apt-get install -y --no-install-recommends gcc python3-dev libpq-dev && rm -rf /var/lib/apt/lists/*)

# Copy python packages list and install dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy FastAPI source files
COPY . .

# Expose FastAPI Port
EXPOSE 8000

# Run FastAPI server using uvicorn (binding to 0.0.0.0 for docker routing)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
