"""Start both local services on dedicated ports; run with backend/venv/bin/python."""
import os
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
children = []

def stop(*_):
    for process in children:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGTERM)
    for process in children:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)


def main():
    for port in (5188, 8018):
        with socket.socket() as probe:
            if probe.connect_ex(('127.0.0.1', port)) == 0:
                raise SystemExit(f'Port {port} is already in use. Stop the existing SignBridge launcher before starting another.')
    env = {**os.environ, **{k:v for k,v in dotenv_values(ROOT / '.env').items() if v is not None}}
    origins = set(env.get('CORS_ORIGINS','').split(','))
    origins.update(('http://localhost:5188','http://127.0.0.1:5188'))
    env['CORS_ORIGINS'] = ','.join(sorted(origins - {''}))
    children.append(subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8018'], cwd=ROOT/'backend', env=env, start_new_session=True))
    for _ in range(60):
        if children[0].poll() is not None:
            raise RuntimeError('API server could not start. See the error above.')
        try:
            with urllib.request.urlopen('http://127.0.0.1:8018/health',timeout=1) as response:
                if response.status == 200: break
        except OSError:
            time.sleep(.5)
    else:
        raise RuntimeError('API server did not become ready.')
    children.append(subprocess.Popen(['npm','run','dev','--','--host','127.0.0.1'],cwd=ROOT/'frontend',env=env,start_new_session=True))
    print('\nSignBridge: http://localhost:5188 — API: http://127.0.0.1:8018\n',flush=True)
    while all(process.poll() is None for process in children):
        time.sleep(.5)

if __name__ == '__main__':
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        main()
    except KeyboardInterrupt:
        pass
    finally:
        stop()
