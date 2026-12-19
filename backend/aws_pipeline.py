import json
import os
import uuid
import boto3
import requests
from dotenv import load_dotenv

load_dotenv()

REGION = os.getenv("AWS_REGION", "us-east-1")
BUCKET = os.getenv("S3_BUCKET_NAME")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

s3 = boto3.client("s3", region_name=REGION) if os.getenv("AWS_ACCESS_KEY_ID") else None


def upload_to_s3(file_bytes: bytes, filename: str) -> tuple[str, str]:
    key = f"uploads/{uuid.uuid4()}_{filename}"
    if not s3:
        return key, f"local://{key}"
    s3.put_object(Bucket=BUCKET, Key=key, Body=file_bytes)
    return key, f"s3://{BUCKET}/{key}"


def transcribe_audio(file_bytes: bytes, filename: str) -> str:
    url = "https://api.groq.com/openai/v1/audio/transcriptions"
    headers = {"Authorization": f"Bearer {GROQ_API_KEY}"}
    files = {"file": (filename, file_bytes)}
    data = {"model": "whisper-large-v3-turbo"}

    resp = requests.post(url, headers=headers, files=files, data=data, timeout=60)
    resp.raise_for_status()
    return resp.json().get("text", "")


def analyze_scam_transcript(transcript: str) -> dict:
    system_prompt = """You are Holiday Proof, a scam-detection analyst focused on festive and year-end fraud (fake courier/parcel calls, bank KYC traps, OTP/UPI phishing, impersonation).
Respond ONLY with valid JSON matching this exact structure:
{
  "risk_score": 0,
  "verdict": "SAFE" | "SUSPICIOUS" | "HIGH RISK",
  "tactics": ["short tactic name"],
  "explanation": "1-2 clear sentences explaining why.",
  "action": "One concrete next step for the user.",
  "family_warning": "A short, ready-to-forward WhatsApp warning message."
}"""

    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": "qwen/qwen3.8-27b",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Transcript:\n{transcript}"},
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
    }

    resp = requests.post(url, headers=headers, json=payload, timeout=60)
    if not resp.ok:
        print(f"Groq error {resp.status_code}: {resp.text}")
    resp.raise_for_status()
    content = resp.json()["choices"][0]["message"]["content"]
    return json.loads(content)
