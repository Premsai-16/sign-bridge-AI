import asyncio
import pytest
from starlette.exceptions import HTTPException
from app.main import FrontendFiles


def test_client_routes_load_but_missing_assets_and_api_remain_404(tmp_path):
    (tmp_path / 'index.html').write_text('<html>SignBridge</html>')
    files = FrontendFiles(directory=tmp_path, html=True)
    for route in ('login', 'conversation', 'learn'):
        response = asyncio.run(files.get_response(route, {'method': 'GET', 'headers': []}))
        assert response.status_code == 200
        assert str(response.path).endswith('index.html')
    for route in ('api/v1/missing', 'assets/missing.js', 'audio/missing.wav', '../private.env'):
        with pytest.raises(HTTPException) as error:
            asyncio.run(files.get_response(route, {'method': 'GET', 'headers': []}))
        assert error.value.status_code == 404


def test_hand_tracking_assets_have_browser_cache_headers(tmp_path):
    (tmp_path / 'models').mkdir()
    (tmp_path / 'models' / 'hand_landmarker.task').write_bytes(b'model')
    (tmp_path / 'mediapipe' / 'wasm').mkdir(parents=True)
    (tmp_path / 'mediapipe' / 'wasm' / 'vision.wasm').write_bytes(b'wasm')
    (tmp_path / 'index.html').write_text('app')
    files = FrontendFiles(directory=tmp_path)
    for path in ('models/hand_landmarker.task', 'mediapipe/wasm/vision.wasm'):
        response = asyncio.run(files.get_response(path, {'method': 'GET', 'headers': []}))
        assert response.headers['cache-control'] == 'public, max-age=86400'
    response = asyncio.run(files.get_response('index.html', {'method': 'GET', 'headers': []}))
    assert 'max-age=86400' not in response.headers.get('cache-control', '')
