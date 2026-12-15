#!/usr/bin/env python3
"""관리 페이지(/admin/)의 '사이트에 올리기' 버튼용 로컬 도우미.
이 컴퓨터 안(127.0.0.1)에서만 접속되며, 하는 일은 두 가지뿐입니다:
  GET  /status   → git 변경 파일 목록
  GET  /last     → 마지막 배포 결과 (페이지가 새로고침돼도 다시 보여 주기 위해)
  POST /publish  → ./publish.sh "메시지" 실행 후 출력 반환
  GET  /private-status → _writing/private(비공개 글 저장소)의 git 변경 목록
  POST /private-sync   → 그 저장소에서 add · commit · pull --rebase · push
preview.sh 가 함께 켜고, 끄면 같이 꺼집니다."""
import json, os, subprocess, sys, time, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 4001
ALLOWED = ("http://127.0.0.1:4000", "http://localhost:4000")
LAST = {"state": "idle", "output": "", "ts": 0}
LOCK = threading.Lock()
PRIVATE = os.path.join(ROOT, "_writing", "private")

def git(*args):
    return subprocess.run(["git", "-c", "core.quotepath=off", *args], cwd=PRIVATE, capture_output=True, text=True)

class H(BaseHTTPRequestHandler):
    def _cors(self):
        o = self.headers.get("Origin", "")
        if o in ALLOWED:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    def _send(self, code, text):
        body = text.encode("utf-8")
        self.send_response(code); self._cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8"); self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path == "/last": return self._send(200, json.dumps(LAST, ensure_ascii=False))
        if self.path == "/private-status":
            if not os.path.isdir(os.path.join(PRIVATE, ".git")): return self._send(200, json.dumps({"repo": False, "changes": []}))
            out = git("status", "--short").stdout
            return self._send(200, json.dumps({"repo": True, "changes": [l.strip() for l in out.splitlines() if l.strip()]}, ensure_ascii=False))
        if self.path != "/status": return self._send(404, "not found")
        r = subprocess.run(["git", "-c", "core.quotepath=off", "status", "--short"], cwd=ROOT, capture_output=True, text=True)
        self._send(200, r.stdout)
    def _private_sync(self, msg):
        if not os.path.isdir(os.path.join(PRIVATE, ".git")): return self._send(400, "_writing/private 에 git 저장소가 없습니다.")
        if not LOCK.acquire(blocking=False): return self._send(409, "이미 올리는 중입니다.")
        try:
            log, ok = [], True
            if git("status", "--porcelain").stdout.strip():
                for cmd in (["add", "-A"], ["commit", "-q", "-m", msg or "Update"]):
                    r = git(*cmd); log.append(((r.stdout + r.stderr).strip()))
                    if r.returncode: ok = False; break
            if ok:
                for cmd in (["pull", "--rebase", "-q"], ["push", "-q", "origin", "HEAD"]):
                    r = git(*cmd); log.append(((r.stdout + r.stderr).strip()))
                    if r.returncode: ok = False; break
            out = "\n".join(l for l in log if l) or "(출력 없음)"
            self._send(200 if ok else 500, ("→ 비공개 저장소와 동기화했습니다.\n" if ok else "실패:\n") + out)
        finally:
            LOCK.release()
    def do_POST(self):
        if self.path == "/private-sync":
            if self.headers.get("Origin", "") not in ALLOWED: return self._send(403, "forbidden")
            n = int(self.headers.get("Content-Length", "0") or 0)
            try: msg = json.loads(self.rfile.read(n) or b"{}").get("message", "").strip()
            except Exception: msg = ""
            return self._private_sync(msg)
        if self.path != "/publish": return self._send(404, "not found")
        if self.headers.get("Origin", "") not in ALLOWED: return self._send(403, "forbidden")
        n = int(self.headers.get("Content-Length", "0") or 0)
        try: msg = json.loads(self.rfile.read(n) or b"{}").get("message", "").strip()
        except Exception: msg = ""
        if not LOCK.acquire(blocking=False): return self._send(409, "이미 올리는 중입니다.")
        try:
            LAST.update(state="running", output="", ts=time.time())
            r = subprocess.run(["./publish.sh", msg or "Update site"], cwd=ROOT, capture_output=True, text=True)
            out = (r.stdout + r.stderr).strip() or "(출력 없음)"
            LAST.update(state="ok" if r.returncode == 0 else "error", output=out, ts=time.time())
            self._send(200 if r.returncode == 0 else 500, out)
        finally:
            LOCK.release()
    def log_message(self, *a): pass

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
