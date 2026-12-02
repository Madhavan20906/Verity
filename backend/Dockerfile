FROM python:3.11-slim

WORKDIR /app

# System deps for PyMuPDF and torch CPU
RUN apt-get update && apt-get install -y --no-install-recommends \
    libmupdf-dev curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps first (layer cache)
COPY pyproject.toml .
RUN pip install --no-cache-dir -e ".[dev]"

# Model cache outside /root: Hugging Face Spaces runs the container as uid 1000
ENV HF_HOME=/app/.cache/huggingface

# Download models at build time so startup is instant
RUN python -c "\
from sentence_transformers import SentenceTransformer; \
SentenceTransformer('BAAI/bge-small-en-v1.5'); \
from transformers import AutoTokenizer, AutoModelForSequenceClassification; \
AutoTokenizer.from_pretrained('cross-encoder/nli-deberta-v3-base'); \
AutoModelForSequenceClassification.from_pretrained('cross-encoder/nli-deberta-v3-base'); \
print('Models downloaded.')"

COPY app/ ./app/
COPY samples/ ./samples/
COPY benchmark/results/ ./benchmark/results/

RUN mkdir -p /app/data && chmod -R 777 /app/data /app/.cache

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
