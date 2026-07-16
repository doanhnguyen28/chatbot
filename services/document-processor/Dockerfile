FROM python:3.11-slim AS base
WORKDIR /app
ENV PYTHONUNBUFFERED=1

# Tesseract OCR cho PDF scan (tiếng Việt + tiếng Anh)
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-vie \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
CMD ["python", "-m", "app.main"]
