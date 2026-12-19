const API_URL = "http://127.0.0.1:8000/analyze";

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const fileLabel = document.getElementById("fileLabel");
const recordBtn = document.getElementById("recordBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
const audioPreview = document.getElementById("audioPreview");
const statusText = document.getElementById("statusText");
const resultSection = document.getElementById("resultSection");
const copyBtn = document.getElementById("copyBtn");

let selectedFile = null;
let mediaRecorder = null;
let recordedChunks = [];

function setSelectedFile(file) {
    selectedFile = file;
    fileLabel.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    audioPreview.src = URL.createObjectURL(file);
    audioPreview.hidden = false;
    analyzeBtn.disabled = false;
    resultSection.hidden = true;
}

dropZone.addEventListener("click", () => fileInput.click());

dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    if (e.dataTransfer.files.length) {
        setSelectedFile(e.dataTransfer.files[0]);
    }
});

fileInput.addEventListener("change", (e) => {
    if (e.target.files.length) {
        setSelectedFile(e.target.files[0]);
    }
});

recordBtn.addEventListener("click", async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        recordBtn.textContent = "Record Voice Note";
        recordBtn.classList.remove("recording");
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recordedChunks = [];
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunks, { type: "audio/webm" });
            const file = new File([blob], "live_recording.webm", { type: "audio/webm" });
            setSelectedFile(file);
            stream.getTracks().forEach((t) => t.stop());
        };

        mediaRecorder.start();
        recordBtn.textContent = "Stop Recording";
        recordBtn.classList.add("recording");
    } catch (err) {
        statusText.textContent = "Microphone access denied or unavailable.";
        statusText.hidden = false;
    }
});

analyzeBtn.addEventListener("click", async () => {
    if (!selectedFile) return;

    analyzeBtn.disabled = true;
    resultSection.hidden = true;
    statusText.textContent = "Uploading audio → Transcribing with Whisper → Analyzing with Llama...";
    statusText.hidden = false;

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
        const res = await fetch(API_URL, {
            method: "POST",
            body: formData,
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || `Server error (${res.status})`);
        }

        const data = await res.json();
        renderResult(data);
        statusText.hidden = true;
    } catch (err) {
        statusText.textContent = `Error: ${err.message}`;
    } finally {
        analyzeBtn.disabled = false;
    }
});

function renderResult(data) {
    const verdictEl = document.getElementById("verdictText");
    const scoreEl = document.getElementById("scoreText");

    const verdict = (data.verdict || "UNKNOWN").toUpperCase();
    verdictEl.textContent = verdict;
    scoreEl.textContent = `${data.risk_score ?? 0}/100`;

    const colorClass =
        verdict === "HIGH RISK" ? "high-risk" :
            verdict === "SUSPICIOUS" ? "suspicious" : "safe";

    verdictEl.className = colorClass;
    scoreEl.className = `score ${colorClass}`;

    const tacticsList = document.getElementById("tacticsList");
    tacticsList.innerHTML = "";
    (data.tactics || []).forEach((tactic) => {
        const span = document.createElement("span");
        span.className = "tag";
        span.textContent = tactic;
        tacticsList.appendChild(span);
    });

    document.getElementById("explanationText").textContent = data.explanation || "";
    document.getElementById("actionText").textContent = data.action || "";
    document.getElementById("warningText").textContent = data.family_warning || "";
    document.getElementById("transcriptText").textContent = data.transcript || "(No speech detected)";
    document.getElementById("s3KeyText").textContent = data.s3_key ? `Object Key: ${data.s3_key}` : "";

    resultSection.hidden = false;
}

copyBtn.addEventListener("click", () => {
    const text = document.getElementById("warningText").textContent;
    navigator.clipboard.writeText(text).then(() => {
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy Message"), 1500);
    });
});
