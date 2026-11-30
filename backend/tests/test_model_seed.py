import base64
import gzip
import json
from app.model_seed import restore_model_seed


def test_seed_restores_model_without_overwriting_new_training(tmp_path, monkeypatch):
    destination = tmp_path / 'data' / 'published-model.json'
    monkeypatch.setenv('SHARED_MODEL_PATH', str(destination))
    secret = tmp_path / 'model.b64'
    model = {'labels': ['hello'], 'templates': {'hello': [[1, 2]]}}
    secret.write_bytes(base64.b64encode(gzip.compress(json.dumps(model).encode())))
    assert restore_model_seed(secret)
    assert json.loads(destination.read_text()) == model
    destination.write_text('{"newer":true}')
    assert not restore_model_seed(secret)
    assert json.loads(destination.read_text()) == {'newer': True}
