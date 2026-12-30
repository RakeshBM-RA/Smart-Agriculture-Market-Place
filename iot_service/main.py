
import asyncio
import io
import os
import tempfile
import wave

import av
from fastapi import FastAPI, UploadFile, File, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel

# Compatibility with the installed PyAV version
_orig_open = av.open

def _open(*args, **kwargs):
    kwargs.pop("metadata_errors", None)
    return _orig_open(*args, **kwargs)

av.open = _open

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

model = WhisperModel("small", device="cpu", compute_type="int8")

SAMPLE_RATE = 16000
BYTES_PER_SECOND = SAMPLE_RATE * 2
PARTIAL_INTERVAL = 4
PARTIAL_WINDOW = 10


def transcribe_pcm(pcm_data: bytes):
    if not pcm_data:
        return "", None, 0.0

    if len(pcm_data) % 2:
        pcm_data = pcm_data[:-1]

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = tmp.name

    try:
        with wave.open(tmp_path, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(SAMPLE_RATE)
            wav.writeframes(pcm_data)

        segments, info = model.transcribe(
            tmp_path,
            task="transcribe",
            beam_size=1,
            vad_filter=True,
        )

        transcript = "".join(segment.text for segment in segments).strip()

        return (
            transcript,
            info.language,
            info.language_probability,
        )
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file")

    data = await file.read()

    if not data:
        raise HTTPException(status_code=400, detail="Empty audio")

    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large")

    suffix = os.path.splitext(file.filename)[1] or ".webm"

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(data)
        tmp_path = tmp.name

    try:
        segments, info = await asyncio.to_thread(
            lambda: model.transcribe(
                tmp_path,
                task="transcribe",
                beam_size=1,
                vad_filter=True,
            )
        )

        transcript = "".join(segment.text for segment in segments).strip()

        return {
            "success": True,
            "detected_language": info.language,
            "language_probability": info.language_probability,
            "transcript": transcript,
            "model": "small",
        }
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


@app.websocket("/ws/transcribe")
async def live_transcribe(websocket: WebSocket):
    await websocket.accept()

    audio_buffer = bytearray()
    last_partial_size = 0

    try:
        while True:
            message = await websocket.receive()

            if message.get("type") == "websocket.disconnect":
                break

            if message.get("text"):
                import json

                command = json.loads(message["text"])

                if command.get("type") == "stop":
                    if len(audio_buffer) < SAMPLE_RATE:
                        await websocket.send_json({
                            "type": "error",
                            "message": "Please speak for at least one second.",
                        })
                        break

                    transcript, detected, probability = await asyncio.to_thread(
                        transcribe_pcm, bytes(audio_buffer)
                    )

                    await websocket.send_json({
                        "type": "final",
                        "transcript": transcript,
                        "detected_language": detected,
                        "language_probability": probability,
                    })
                    break

            if message.get("bytes"):
                audio_buffer.extend(message["bytes"])

                current_size = len(audio_buffer)

                if (
                    current_size - last_partial_size
                    >= PARTIAL_INTERVAL * BYTES_PER_SECOND
                ):
                    last_partial_size = current_size

                    window_bytes = PARTIAL_WINDOW * BYTES_PER_SECOND
                    recent_audio = bytes(audio_buffer[-window_bytes:])

                    transcript, detected, probability = await asyncio.to_thread(
                        transcribe_pcm, recent_audio
                    )

                    await websocket.send_json({
                        "type": "partial",
                        "transcript": transcript,
                        "detected_language": detected,
                        "language_probability": probability,
                    })

    except WebSocketDisconnect:
        pass
    except Exception as error:
        try:
            await websocket.send_json({
                "type": "error",
                "message": str(error),
            })
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
