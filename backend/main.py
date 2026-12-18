from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from aws_pipeline import analyze_scam_transcript, transcribe_audio, upload_to_s3

app = FastAPI(title="Holiday Proof API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/analyze")
async def analyze_audio(file: UploadFile = File(...)):
    ext = file.filename.split(".")[-1].lower()
    if ext not in ("mp3", "wav", "m4a", "mp4", "ogg", "webm"):
        raise HTTPException(status_code=400, detail="Unsupported audio format")

    file_bytes = await file.read()
    key, _ = upload_to_s3(file_bytes, file.filename)
    transcript = transcribe_audio(file_bytes, file.filename)
    analysis = analyze_scam_transcript(transcript)

    return {
        "s3_key": key,
        "transcript": transcript,
        **analysis,
    }
