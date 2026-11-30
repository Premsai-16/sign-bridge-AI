"""Restore an approved deployment vocabulary from a Render runtime secret file."""
import base64
import gzip
import io
import json
import os
from pathlib import Path


def restore_model_seed(secret=Path('/etc/secrets/signbridge-model.gz.b64')):
    destination = Path(os.getenv('SHARED_MODEL_PATH', str(Path(__file__).resolve().parents[1] / 'data' / 'published-model.json')))
    if destination.exists() or not secret.is_file():
        return False
    packed = base64.b64decode(secret.read_bytes(), validate=True)
    with gzip.GzipFile(fileobj=io.BytesIO(packed)) as source:
        raw = source.read(20_000_001)
    if len(raw) > 20_000_000:
        raise ValueError('Deployment model exceeds the supported size')
    model = json.loads(raw)
    if not isinstance(model, dict) or not model.get('labels') or not model.get('templates'):
        raise ValueError('Deployment model is missing vocabulary or templates')
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix('.seed.tmp')
    temporary.write_bytes(raw)
    temporary.replace(destination)
    return True
