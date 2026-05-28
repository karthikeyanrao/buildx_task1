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

# Copy Django source files
COPY . .

# Expose Django Admin / Auth Port
EXPOSE 8001

# Run Django development server (binding to 0.0.0.0 for docker routing)
CMD ["python", "manage.py", "runserver", "0.0.0.0:8001"]
