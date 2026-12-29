#!/usr/bin/env python3
"""Runs the update tests against a built Kindlemark.exe, with a local stand-in for GitHub.

    python native/tests/update-run.py [path to Kindlemark.exe] [--only name,name]

Nothing here talks to the internet. The app runs hidden and silent. Results go to native/tests/out/upd/.
The exe under test is copied into out/upd/app/ before the install tests, so the build output is never swapped.
"""
import hashlib, json, os, shutil, socket, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
NATIVE = os.path.dirname(HERE)
args = [a for a in sys.argv[1:] if not a.startswith("--")]
only = next((a.split("=", 1)[1].split(",") for a in sys.argv[1:] if a.startswith("--only=")), None)
EXE = os.path.abspath(args[0]) if args else os.path.join(NATIVE, "target", "release", "Kindlemark.exe")
OUT = os.path.join(HERE, "out", "upd")
EMPTY = os.path.join(HERE, "empty")
failures, passed = [], 0


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print(f"  ok    {name}")
    else:
        failures.append(name)
        print(f"  FAIL  {name}  {detail}")


def fresh(path):
    shutil.rmtree(path, ignore_errors=True)
    os.makedirs(path)
    return path


def run(exe, name, feed, mode, extra=(), tail=(), env=None, wait=True, version="0.9.0", data=None):
    data = data or fresh(os.path.join(OUT, name, "data"))
    with open(os.path.join(data, "storage.json"), "w") as f:
        f.write('{"kindlemark.mute":"1"}')
    result = os.path.join(OUT, name, "result.json")
    cmd = [exe, "--hidden", "--dev", EMPTY, "--data", data, "--timeout", "120", "--eval", os.path.join(HERE, "update.js")]
    if feed:
        cmd += ["--update-feed", feed]
    if version:
        cmd += ["--version-as", version]
    cmd += list(extra) + ["--", mode, result] + list(tail)
    log = open(os.path.join(OUT, name, "output.txt"), "w")
    p = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=env)
    if not wait:
        return p, result, data
    code = p.wait(timeout=180)
    try:
        return code, json.load(open(result, encoding="utf-8")), data
    except (OSError, ValueError) as e:
        return code, {"error": f"no result: {e}"}, data


def requests(log, since=0):
    try:
        return [json.loads(l) for l in open(log, encoding="utf-8").read().splitlines()][since:]
    except OSError:
        return []


def wait_for(test, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if test():
            return True
        time.sleep(0.2)
    return False


def main():
    if not os.path.isfile(EXE):
        sys.exit(f"{EXE} is not there. Build it first.")
    os.makedirs(OUT, exist_ok=True)
    built = subprocess.run([EXE, "--version"], capture_output=True, text=True).stdout.strip().split()[-1]
    print(f"Testing {EXE} (version {built})")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server_log = os.path.join(OUT, "requests.jsonl")
    if os.path.exists(server_log):
        os.remove(server_log)
    signed = sys.executable  # python.exe from python.org is signed; used as "a signed program that is not Kindlemark"
    server = subprocess.Popen([sys.executable, os.path.join(HERE, "update-server.py"), str(port), EXE, built, server_log, signed], stdout=subprocess.PIPE, text=True)
    try:
        server.stdout.readline()
        base = f"http://127.0.0.1:{port}"
        tests(base, built, server_log, signed)
    finally:
        server.terminate()
        server.wait()
    print(f"\n{passed} passed, {len(failures)} failed")
    if failures:
        print("Failed: " + "; ".join(failures))
        sys.exit(1)


def want(name):
    return only is None or name in only


def tests(base, built, server_log, signed):
    older = "0.9.0"
    size, sha = os.path.getsize(EXE), hashlib.sha256(open(EXE, "rb").read()).hexdigest()

    if want("args"):
        print("command line")
        r = subprocess.run([EXE, "--update-feed", base + "/latest", "--hidden"], capture_output=True, text=True)
        check("a 127.0.0.1 feed is refused without --eval", r.returncode == 2 and "only together with --eval" in r.stderr, r.stderr)
        r = subprocess.run([EXE, "--update-feed", os.path.join(OUT, "feed.json"), "--hidden"], capture_output=True, text=True)
        check("a file feed is refused without --eval", r.returncode == 2, r.stderr)
        r = subprocess.run([EXE, "--update-feed", "http://example.com/x", "--hidden", "--eval", "x.js"], capture_output=True, text=True)
        check("a plain http feed elsewhere is refused even with --eval", r.returncode == 2, r.stderr)
        r = subprocess.run([EXE, "--update-allow-unsigned", "--hidden"], capture_output=True, text=True)
        check("--update-allow-unsigned is refused without a test feed", r.returncode == 2, r.stderr)
        r = subprocess.run([EXE, "--update-feed", "https://api.github.com/x", "--update-allow-unsigned", "--hidden", "--eval", "x.js"], capture_output=True, text=True)
        check("--update-allow-unsigned is refused with an https feed", r.returncode == 2, r.stderr)
        r = subprocess.run([EXE, "--version-as", "abc"], capture_output=True, text=True)
        check("--version-as wants a version", r.returncode == 2, r.stderr)

    if want("misc"):
        print("paths, notices, refusals")
        code, r, data = run(EXE, "misc", None, "misc", version=None)
        check("runs", code == 0 and "error" not in r, r.get("error", code))
        check("current is the built version", r.get("current") == built and r.get("version") == built, r.get("current"))
        check("the taskbar identity is TechSavageWorks.Kindlemark", r.get("appId") == "TechSavageWorks.Kindlemark", r.get("appId"))
        check("dataDir and logPath", os.path.samefile(r.get("dataDir", "."), data) and r.get("logPath", "").endswith("Kindlemark.log") and os.path.isfile(r.get("logPath", "")), (r.get("dataDir"), r.get("logPath")))
        check("openPath accepts the log and the folder", r.get("openLog") is True and r.get("openDir") is True)
        check("openPath refuses a missing or relative path", r.get("openMissing") is False and r.get("openRelative") is False)
        check("notices name the parts", r.get("noticesLength", 0) > 100000 and len(r.get("noticesNames", [])) == 7, r.get("noticesNames"))
        shown = os.path.join(data, "THIRD-PARTY-NOTICES.txt")
        check("showNotices writes the file into the data folder", r.get("showNotices") is True and os.path.isfile(shown) and os.path.getsize(shown) > 100000)
        check("state starts idle, no result, nothing kept", r.get("state") == {"phase": "idle", "received": 0, "total": 0, "version": "", "error": ""} and r.get("result") is None and r.get("last") is None, r.get("state"))
        check("download before a check is refused in words", r.get("downloadFirst", {}).get("ok") is False and "Check for updates first" in r["downloadFirst"]["error"], r.get("downloadFirst"))
        check("install with nothing ready is refused in words", r.get("installFirst", {}).get("ok") is False and "no downloaded update" in r["installFirst"]["error"], r.get("installFirst"))

    if want("check"):
        print("check: answer, single flight, one-minute cache, ETag")
        n0 = len(requests(server_log))
        code, r, data = run(EXE, "check", base + "/latest", "check")
        f = r.get("first", {})
        check("runs", code == 0 and "error" not in r, r.get("error", code))
        check("current follows --version-as; KHost.version does not", r.get("current") == older and r.get("version") == built)
        check("two checks at once are one", r.get("singleFlight") is True and r.get("phaseWhileChecking") == "checking" and r.get("phaseAfter") == "idle")
        check("answer", f.get("ok") is True and f.get("latest") == built and f.get("newer") is True and f.get("cached") is False and f.get("asset") == {"name": "Kindlemark.exe", "size": size, "sha256": sha} and f.get("url", "").startswith("https://github.com/") and f.get("published") == "2026-12-29T10:00:00Z" and "A test release" in f.get("notes", "") and f.get("checkedAt", 0) > 1.7e12, f)
        check("a second check inside a minute is the kept answer", r.get("again", {}).get("cached") is True and r["again"]["checkedAt"] == f.get("checkedAt"))
        check("a forced check asks again and takes 304", r.get("forced", {}).get("ok") is True and r["forced"]["cached"] is True and r["forced"]["checkedAt"] >= f.get("checkedAt", 0))
        got = requests(server_log, n0)
        check("exactly two requests, the second with If-None-Match", [x["path"] for x in got] == ["/latest", "/latest"] and got[0]["match"] == "" and got[1]["match"] == '"kindlemark-test-1"', got)
        check("User-Agent is Kindlemark", all(x["agent"] == "Kindlemark" for x in got), got)
        kept = os.path.join(data, "update", "check.json")
        check("the answer and ETag are kept in the data folder", os.path.isfile(kept) and json.load(open(kept))["etag"] == '"kindlemark-test-1"')
        # a second run with the same data folder: inside a minute it must not ask at all
        n1 = len(requests(server_log))
        code, r2, _ = run(EXE, "check", base + "/latest", "misc", data=data)
        check("the next start knows the kept answer without asking", r2.get("last", {}).get("latest") == built and len(requests(server_log)) == n1, r2.get("last"))
        code, r3, _ = run(EXE, "check", base + "/latest", "check", version="1.0.0" if built != "1.0.0" else built, data=data)
        check("the same version is not newer", r3.get("first", {}).get("ok") is True and r3["first"]["newer"] is False, r3.get("first"))
        code, r4, _ = run(EXE, "check", base + "/latest", "check", version="99.0", data=data)
        check("an older release is not newer; 1.10 is above 1.9", r4.get("first", {}).get("newer") is False)
        n2 = len(requests(server_log))
        code, r6, _ = run(EXE, "check-last", base + "/last", "check")
        check("a good answer that used up the allowance stands; no second request", r6.get("first", {}).get("ok") is True and r6.get("forced", {}).get("ok") is True and r6["forced"]["cached"] is True and len(requests(server_log)) - n2 == 1, (r6.get("forced"), len(requests(server_log)) - n2))
        code, r5, _ = run(EXE, "check-moved", base + "/moved", "check")
        check("a feed that moved on the same server is followed", r5.get("first", {}).get("ok") is True, r5.get("first"))

    if want("fail"):
        print("check: failures never read as up to date")
        for name, path, words, wait in [("limited", "/limited", "too many checks", (1700, 1800)), ("retry", "/retry", "too many checks", (110, 120)), ("broken", "/broken", "error 500", (60, 60)), ("garbage", "/garbage", "could not be understood", (60, 60)), ("none", "/none", "No release of Kindlemark has been published", (0, 0))]:
            n0 = len(requests(server_log))
            code, r, data = run(EXE, "fail-" + name, base + path, "fail")
            f = r.get("first", {})
            check(f"{name}: ok false, words, retryAfter", f.get("ok") is False and words in f.get("error", "") and wait[0] <= f.get("retryAfter", -1) <= wait[1] and f.get("offline") is False, f)
            check(f"{name}: state is error with the same words", r.get("state", {}).get("phase") == "error" and r["state"]["error"] == f.get("error"))
            n = len(requests(server_log)) - n0
            check(f"{name}: asked {'once' if wait[1] else 'again only when forced'}", n == (1 if wait[1] else 2) and r.get("again", {}).get("ok") is False and r.get("forced", {}).get("ok") is False, n)
            if wait[1]:
                check(f"{name}: the forced check says how long to wait", r["forced"]["retryAfter"] > 0 and "Try again in" in r["forced"]["error"], r.get("forced"))
        code, r, _ = run(EXE, "fail-offline", "http://127.0.0.1:9/latest", "fail")
        f = r.get("first", {})
        check("nothing listening: ok false, offline true, no waiting", f.get("ok") is False and f.get("offline") is True and f.get("retryAfter") == 0 and "offline" in f.get("error", ""), f)
        missing = os.path.join(OUT, "no-such-feed.json")
        code, r, _ = run(EXE, "fail-file", missing, "fail")
        check("a missing feed file: ok false", r.get("first", {}).get("ok") is False and "could not be read" in r["first"]["error"], r.get("first"))

    if want("facts"):
        print("what Windows says about signatures")
        tampered = os.path.join(fresh(os.path.join(OUT, "facts")), "tampered.exe")
        blob = bytearray(open(signed, "rb").read())
        blob[len(blob) // 3] ^= 0xFF
        open(tampered, "wb").write(blob)
        code, r, _ = run(EXE, "facts", None, "facts", tail=[EXE, signed, tampered], version=None)
        files = r.get("files", [{}, {}, {}])
        json.dump({"exeSigned": files[0].get("signed")}, open(os.path.join(OUT, "facts.json"), "w"))
        check("this exe: product Kindlemark, its version, its checksum", files[0].get("product") == "Kindlemark" and files[0].get("version") == built and files[0].get("sha256") == hashlib.sha256(open(EXE, "rb").read()).hexdigest(), files[0])
        print(f"        this exe is {'signed by ' + files[0]['signer'] if files[0].get('signed') else 'not signed: ' + str(files[0].get('why'))}")
        if files[1].get("signed"):
            check("a signed program: signer subject is read", "CN=" in files[1]["signer"], files[1])
            print(f"        {os.path.basename(signed)}: {files[1]['signer']}")
            check("the same program with one byte changed is refused", files[2].get("signed") is False and "changed after it was signed" in files[2].get("why", ""), files[2])
        else:
            print(f"        skipped: {signed} is not signed here ({files[1].get('why')})")

    if want("download"):
        print("download: progress, checks, refusals")
        code, r, data = run(EXE, "download-unsigned", base + "/latest", "download")
        d = r.get("download", {})
        staged = os.path.join(data, "update")
        left = sorted(os.listdir(staged)) if os.path.isdir(staged) else []
        facts = os.path.join(OUT, "facts.json")  # written by the "facts" group, which runs first
        if os.path.exists(facts) and json.load(open(facts)).get("exeSigned"):
            check("a signed build is accepted", d.get("ok") is True, d)
        else:
            check("an unsigned file is refused (this build is not signed)", d.get("ok") is False and "signature is not valid: it is not signed" in d.get("error", ""), d)
            check("the refused file is deleted", left == ["check.json"], left)
            check("state is error", r.get("state", {}).get("phase") == "error" and r["state"]["received"] == 0, r.get("state"))
        check("progress reached the whole file", r.get("progressLast", [0, 0, 0])[1:] == [size, size], r.get("progressLast"))
        check("phases went downloading, verifying", "downloading" in r.get("phases", []) and "verifying" in r.get("phases", []), r.get("phases"))
        check("a second download call joins the first", r.get("joined") is True)

        code, r, data = run(EXE, "download-ok", base + "/slow", "download", extra=["--update-allow-unsigned"])
        d = r.get("download", {})
        left = sorted(os.listdir(os.path.join(data, "update")))
        check("with the signature check off (test flag) the file is accepted", d == {"ok": True}, d)
        check("state is ready", r.get("state") == {"phase": "ready", "received": size, "total": size, "version": built, "error": ""}, r.get("state"))
        check("the checked file is in <data>\\update", left == [f"Kindlemark-{built}.exe", "check.json"] and hashlib.sha256(open(os.path.join(data, "update", left[0]), "rb").read()).hexdigest() == sha, left)
        check("progress at most about ten times a second", r.get("progressCalls", 0) >= 5 and r["progressCalls"] <= r["ms"] / 100 + 3, (r.get("progressCalls"), r.get("ms")))
        check("download again answers at once when ready", r.get("again") == {"ok": True} and r.get("stateAgain", {}).get("phase") == "ready")

        code, r, data = run(EXE, "download-hop-ok", base + "/hop-ok", "download", extra=["--update-allow-unsigned"])
        check("a redirect to an allowed place is followed", r.get("download") == {"ok": True}, r.get("download"))

        cases = [("away", "/away", "downloads.example.com is not a place Kindlemark downloads from"), ("hop", "/hop", "downloads.example.com is not a place Kindlemark downloads from"), ("badsum", "/badsum", "does not match the release's SHA-256 checksum"), ("badsize", "/badsize", "bytes, and the release says"), ("wrongversion", "/wrongversion", "and the release says 9.9.9"), ("other", "/other", "is not Kindlemark")]
        for name, path, words in cases:
            code, r, data = run(EXE, "download-" + name, base + path, "download", extra=["--update-allow-unsigned"])
            d = r.get("download", {})
            staged = os.path.join(data, "update")
            left = sorted(os.listdir(staged)) if os.path.isdir(staged) else []
            check(f"{name}: refused with the reason", d.get("ok") is False and words in d.get("error", "") and r.get("state", {}).get("phase") == "error", d)
            check(f"{name}: nothing is left behind", left == ["check.json"], left)
        code, r, data = run(EXE, "download-nodigest", base + "/nodigest", "download", extra=["--update-allow-unsigned"])
        check("a release without a checksum: asset is null and download is refused", r.get("check", {}).get("asset") is None and r["check"]["newer"] is True and r.get("download", {}).get("ok") is False and "no Kindlemark.exe with a checksum" in r["download"]["error"], r.get("download"))
        code, r, data = run(EXE, "download-same", base + "/latest", "download", version=built, extra=["--update-allow-unsigned"])
        check("the same version is not downloaded", r.get("download", {}).get("ok") is False and "already the latest version" in r["download"]["error"], r.get("download"))

        code, r, data = run(EXE, "cancel", base + "/slow", "cancel", extra=["--update-allow-unsigned"])
        d = r.get("download", {})
        check("cancel stops the download", d.get("ok") is False and "canceled" in d.get("error", "") and r.get("ms", 9e9) < 3500, (d, r.get("ms")))
        check("after cancel the state is idle and the part file is gone", r.get("state", {}).get("phase") == "idle" and r.get("partFile") == "gone", (r.get("state"), r.get("partFile")))
        check("a new download after cancel works", r.get("again") == {"ok": True} and r.get("stateAgain", {}).get("phase") == "ready", r.get("again"))

    if want("install"):
        print("install: swap, backup, start again, tidy up")
        app = fresh(os.path.join(OUT, "install", "app"))
        target = os.path.join(app, "Kindlemark.exe")
        shutil.copy2(EXE, target)
        # an older backup from an earlier update must be replaced, not kept beside the new one
        open(os.path.join(app, "Kindlemark.old.exe"), "wb").write(b"an older backup")
        result = os.path.join(OUT, "install", "result.json")
        for f in (result, result + ".before.json"):
            if os.path.exists(f):
                os.remove(f)
        p, result, data = run(target, "install", base + "/latest", "install", extra=["--update-allow-unsigned"], wait=False)
        code = p.wait(timeout=120)
        before = json.load(open(result + ".before.json"))
        check("the first process downloaded, was ready, and closed with 0", before.get("download") == {"ok": True} and before.get("stateBefore", {}).get("phase") == "ready" and code == 0, (before.get("download"), code))
        check("the app came back and reports where it came from", wait_for(lambda: os.path.exists(result), 30) and json.load(open(result)).get("result") == {"from": built, "failed": None}, open(result).read() if os.path.exists(result) else "no result")
        time.sleep(1)
        names = sorted(os.listdir(app))
        check("one backup, no new file left", names == ["Kindlemark.exe", "Kindlemark.old.exe"], names)
        check("the backup is the program that was running", hashlib.sha256(open(os.path.join(app, "Kindlemark.old.exe"), "rb").read()).hexdigest() == hashlib.sha256(open(EXE, "rb").read()).hexdigest())
        staged = os.path.join(data, "update", f"Kindlemark-{built}.exe")
        check("the downloaded file is still there in the first seconds", os.path.exists(staged))
        check("the second process ran 12 seconds and closed", wait_for(lambda: json.load(open(result)).get("waited") is True, 40), "")
        time.sleep(1)
        check("after ten healthy seconds the downloaded file is removed, the backup stays", not os.path.exists(staged) and os.path.exists(os.path.join(app, "Kindlemark.old.exe")), sorted(os.listdir(os.path.join(data, "update"))))
        ulog = open(os.path.join(data, "Update.log"), encoding="utf-8").read()
        check("Update.log tells the story", "The update is in place" in ulog, ulog)

        print("install: a failed swap puts the old program back")
        app = fresh(os.path.join(OUT, "rollback", "app"))
        target = os.path.join(app, "Kindlemark.exe")
        shutil.copy2(EXE, target)
        result = os.path.join(OUT, "rollback", "result.json")
        for f in (result, result + ".before.json"):
            if os.path.exists(f):
                os.remove(f)
        env = dict(os.environ, KINDLEMARK_TEST_UPDATE_FAILS="1")
        p, result, data = run(target, "rollback", base + "/latest", "install", extra=["--update-allow-unsigned"], wait=False, env=env)
        p.wait(timeout=120)
        ok = wait_for(lambda: os.path.exists(result), 30)
        got = json.load(open(result)).get("result") if ok else None
        check("the old app came back and says why", ok and got and got["from"] == "0.9.0" and "could not be put in place" in (got["failed"] or ""), got)
        check("the old program file is back in place", os.path.exists(target) and not os.path.exists(os.path.join(app, "Kindlemark.old.exe")), sorted(os.listdir(app)))
        check("the second process ran 12 seconds and closed", wait_for(lambda: json.load(open(result)).get("waited") is True, 40), "")
        time.sleep(1)
        check("the leftover Kindlemark.new.exe is removed after ten seconds", sorted(os.listdir(app)) == ["Kindlemark.exe"], sorted(os.listdir(app)))

        print("install: an older backup that cannot be removed stops the update before anything moves")
        app = fresh(os.path.join(OUT, "blocked", "app"))
        target = os.path.join(app, "Kindlemark.exe")
        shutil.copy2(EXE, target)
        os.makedirs(os.path.join(app, "Kindlemark.old.exe", "in the way"))
        result = os.path.join(OUT, "blocked", "result.json")
        for f in (result, result + ".before.json"):
            if os.path.exists(f):
                os.remove(f)
        p, result, data = run(target, "blocked", base + "/latest", "install", extra=["--update-allow-unsigned"], wait=False)
        p.wait(timeout=120)
        ok = wait_for(lambda: os.path.exists(result), 40)
        got = json.load(open(result)).get("result") if ok else None
        check("the old app came back and says why", ok and got and "older backup" in (got["failed"] or ""), got)
        wait_for(lambda: json.load(open(result)).get("waited") is True, 40)


if __name__ == "__main__":
    main()
