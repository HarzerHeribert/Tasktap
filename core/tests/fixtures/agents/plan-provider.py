"""A loopback model for the opt-in plan_runs native-client test. No credential is needed.

The client first reads a file, then tries to change the plan and finishes. The
second model request witnesses the update and the third witnesses the refusal.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

agent, binary, project, settings_file, prompt_file = sys.argv[1:]
project = Path(project)
settings = json.loads(Path(settings_file).read_text())
target = project / ".align52/project/probe.md"
target.parent.mkdir(parents=True, exist_ok=True)
requests = []
reason = "Change the project plan through align52 project. Run align52 project --help for its commands."


def anthropic(step):
    if step == 1:
        start = {"type": "tool_use", "name": "Read", "id": "toolu_read", "input": {}}
        delta = {"type": "input_json_delta", "partial_json": json.dumps({"file_path": str(project / "task.txt")})}
    elif step == 2:
        item = {"type": "tool_use", "name": "Write", "id": "toolu_1",
                "input": {"file_path": str(target), "content": "Changed."}}
        start = {**item, "input": {}}
        delta = {"type": "input_json_delta", "partial_json": json.dumps(item["input"])}
    else:
        start = {"type": "text", "text": ""}
        delta = {"type": "text_delta", "text": "Finished."}
    msg = {"id": "msg_1", "type": "message", "role": "assistant", "model": "sonnet",
           "content": [], "stop_reason": None, "usage": {"input_tokens": 10, "output_tokens": 0}}
    return [
        {"type": "message_start", "message": msg},
        {"type": "content_block_start", "index": 0, "content_block": start},
        {"type": "content_block_delta", "index": 0, "delta": delta},
        {"type": "content_block_stop", "index": 0},
        {"type": "message_delta", "delta": {"stop_reason": "tool_use" if step <= 2 else "end_turn",
                                           "stop_sequence": None}, "usage": {"output_tokens": 10}},
        {"type": "message_stop"},
    ]


def responses(step):
    if step <= 2:
        patch = "*** Begin Patch\n*** Add File: .align52/project/probe.md\n+Changed.\n*** End Patch"
        item = {"type": "function_call", "name": "exec_command", "id": f"fc_{step}", "call_id": f"call_{step}",
                "arguments": json.dumps({"cmd": "cat task.txt" if step == 1 else "apply_patch <<'PATCH'\n" + patch + "\nPATCH"})}
    else:
        item = {"type": "message", "id": "msg_1", "role": "assistant", "status": "completed",
                "content": [{"type": "output_text", "text": "Finished.", "annotations": []}]}
    record = {"id": "resp_" + str(len(requests)), "object": "response", "created_at": 1000,
              "model": "fixture", "status": "completed", "output": [item],
              "usage": {"input_tokens": 10, "output_tokens": 10, "total_tokens": 20}}
    return [
        {"type": "response.created", "response": {**record, "status": "in_progress", "output": []}},
        {"type": "response.output_item.added", "output_index": 0, "item": {**item, "status": "in_progress"}},
        {"type": "response.output_item.done", "output_index": 0, "item": item},
        {"type": "response.completed", "response": record},
    ]


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.headers.get("Content-Encoding") == "zstd":
            body = subprocess.run(["zstd", "-dc"], input=body, capture_output=True, check=True).stdout
        if "count_tokens" in self.path:
            content, mime = b'{"input_tokens":10}', "application/json"
        else:
            requests.append(json.loads(body))
            if attached and len(requests) == 1:
                # The core fixture publishes after this model request and before the tool.
                (home / "started").touch()
                deadline = time.monotonic() + 12
                while not (home / "published").exists():
                    if time.monotonic() >= deadline:
                        raise TimeoutError("the core did not publish the accepted change")
                    time.sleep(0.01)
            events = (anthropic if agent == "claude" else responses)(len(requests))
            content = "".join(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events).encode()
            mime = "text/event-stream"
        self.send_response(200)
        if agent == "codex":
            # “Home”: the real CLI gets a measured window through its API response.
            self.send_header("x-codex-primary-used-percent", "12.5")
            self.send_header("x-codex-primary-window-minutes", "300")
            self.send_header("x-codex-primary-reset-at", str(int(time.time()) + 3600))
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)


def trust_hooks(flags, env):
    # The same hooks/list handshake as the production adapter. Trust only its session flags.
    with subprocess.Popen([binary, *flags, "app-server", "--listen", "stdio://"],
                          cwd=project, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, text=True) as client:
        try:
            for message in [
                {"id": 1, "method": "initialize", "params": {"clientInfo": {"name": "align52", "version": "0.1"},
                                                             "capabilities": {"experimentalApi": True}}},
                {"method": "initialized"},
                {"id": 2, "method": "hooks/list", "params": {"cwds": [str(project)]}},
            ]:
                print(json.dumps(message), file=client.stdin, flush=True)
            for line in client.stdout:
                reply = json.loads(line)
                if reply.get("id") == 2:
                    entries = [h for f in reply["result"]["data"] for h in f["hooks"] if h["source"] == "sessionFlags"]
                    assert len(entries) * 2 == len(flags), entries
                    states = [json.dumps(h["key"]) + "={trusted_hash=" + json.dumps(h["currentHash"]) + "}" for h in entries]
                    return ["-c", "hooks.state={" + ",".join(states) + "}"]
            raise RuntimeError("Codex closed before listing its hooks")
        finally:
            client.terminate()


with ThreadingHTTPServer(("127.0.0.1", 0), Provider) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    env = dict(os.environ)
    home = Path(env["HOME"])
    (project / "task.txt").write_text("A file for the read tool.")
    if agent == "claude":
        env.update(ANTHROPIC_BASE_URL=url, ANTHROPIC_API_KEY="temporary-fixture",
                   CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1", DISABLE_AUTOUPDATER="1",
                   CLAUDE_CONFIG_DIR=str(Path(env["HOME"]) / ".claude"))
        options = ["-p", "--model", "sonnet", "--tools", "Read,Write", "--allowedTools", "Read,Write",
                   "--setting-sources", ""]
    else:
        env["CODEX_HOME"] = str(Path(env["HOME"]) / ".codex")
        Path(env["CODEX_HOME"]).mkdir(exist_ok=True)
        provider = 'model_providers.fixture={name="Fixture",base_url="' + url + '/v1",wire_api="responses",requires_openai_auth=false}'
        options = ["-c", 'model_provider="fixture"', "-c", provider, "-c", 'model="fixture"',
                   "-c", "projects={" + json.dumps(str(project)) + '={trust_level="trusted"}}',
                   "--ask-for-approval", "never"]
        settings += trust_hooks(settings, env)
    for attached in (True, False):
        requests.clear()
        args = [binary, *options, *(settings if attached else [])]
        if agent == "codex":
            args += ["exec", "--skip-git-repo-check", "--sandbox", "workspace-write"]
        if attached and agent == "claude":
            args += ["--append-system-prompt", Path(prompt_file).read_text()]
        args += ["--", "Review the work"]
        child_env = env.copy()
        if not attached:
            for key in ("ALIGN52_SOCKET", "ALIGN52_TOKEN"):
                child_env.pop(key, None)
        run = subprocess.run(args, cwd=project, env=child_env, stdin=subprocess.DEVNULL,
                             capture_output=True, text=True, timeout=40)
        assert run.returncode == 0 and len(requests) >= 3, run.stderr[-1200:]
        expected = ("Use the starting key.",) if agent == "codex" else ("Make the work visible.", "Keep each worker in its own terminal.")
        for sentence in expected:
            assert (sentence in json.dumps(requests[0])) == attached, (agent, attached, "missing brief", sentence)
        assert ("Use the updated key." in json.dumps(requests[1])) == attached, (agent, attached, "missing live context")
        assert (reason in json.dumps(requests[2])) == attached, (agent, attached, run.stderr[-1600:])
        assert target.exists() != attached, (agent, attached, "plan file", target.exists())
