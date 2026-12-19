from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory
from compiler.compiler import compile_source

ROOT = Path(__file__).resolve().parent.parent
app = Flask(__name__, static_folder=str(ROOT / "frontend"), static_url_path="")

@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")

@app.post("/api/compile")
def compile_route():
    payload = request.get_json(silent=True) or {}
    source = payload.get("source", "")
    if not isinstance(source, str) or not source.strip():
        return jsonify({"success": False, "error": {"stage": "input", "message": "Source code is required.", "line": None}}), 400
    result = compile_source(source)
    return jsonify(result), 200 if result["success"] else 400

@app.post("/api/invoice")
def invoice_route():
    payload = request.get_json(silent=True) or {}
    result = compile_source(payload.get("source", ""))
    if not result["success"]: return jsonify(result), 400
    return jsonify(result["execution"])

if __name__ == "__main__":
    app.run(debug=True)
