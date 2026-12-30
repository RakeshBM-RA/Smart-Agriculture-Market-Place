
from fastapi import FastAPI, UploadFile, File, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import av
import tempfile
import os
import wave
import asyncio

_orig_open = av.open

def _open(*a, **k):
    k.pop("metadata_errors", None)
    return _orig_open(*a, **k)

av.open = _open

from faster_whisper import WhisperModel

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
)

model = WhisperModel("small", device="cpu", compute_type="int8")


def transcribe_file(path):
    segments, info = model.transcribe(
        path,
        task="transcribe",
        beam_size=1,
        vad_filter=True
    )
    text = "".join(segment.text for segment in segments).strip()
    return {
        "success": True,
        "detected_language": info.language,
        "language_probability": info.language_probability,
        "transcript": text,
        "model": "small"
    }


def transcribe_pcm(audio_bytes):
    if not audio_bytes:
        return None

    tmp_path = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
            tmp_path = tmp.name

        with wave.open(tmp_path, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(16000)
            wav.writeframes(audio_bytes)

        return transcribe_file(tmp_path)

    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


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
        return await asyncio.to_thread(transcribe_file, tmp_path)
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


@app.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket):
    await websocket.accept()

    audio_buffer = bytearray()
    last_processed = 0

    try:
        while True:
            message = await websocket.receive()

            if message.get("bytes") is not None:
                audio_buffer.extend(message["bytes"])

                # Process a rolling audio window approximately every 4 seconds.
                if len(audio_buffer) - last_processed >= 128000:
                    last_processed = len(audio_buffer)

                    window = bytes(audio_buffer[-320000:])

                    result = await asyncio.to_thread(
                        transcribe_pcm, window
                    )

                    if result:
                        await websocket.send_json({
                            "type": "partial",
                            **result
                        })

            elif message.get("text") == "stop":
                result = await asyncio.to_thread(
                    transcribe_pcm, bytes(audio_buffer)
                )

                await websocket.send_json({
                    "type": "final",
                    **(result or {
                        "success": False,
                        "transcript": ""
                    })
                })
                break

    except WebSocketDisconnect:
        pass

    except Exception as error:
        try:
            await websocket.send_json({
                "type": "error",
                "message": str(error)
            })
        except Exception:
            pass

    finally:
        try:
            await websocket.close()
        except Exception:
            pass


@app.get("/health")
def health():
    return {"status": "ok"}
