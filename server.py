from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import os
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)


HF_TOKEN = os.getenv("HF_TOKEN")

HF_API_URL = os.getenv("HF_API_URL")

# ─────────────────────────────────────────────────────────────────────────────

MISINFORMATION_LABELS = [
    "misinformation or fake news",
    "financial scam or fraud",
    "health misinformation",
    "conspiracy theory",
    "emotional manipulation or fear mongering",
    "authentic and trustworthy content",
]

def classify_with_huggingface(text):
    headers = {"Authorization": f"Bearer {HF_TOKEN}"}
    payload = {
        "inputs": text,
        "parameters": {
            "candidate_labels": MISINFORMATION_LABELS,
            "multi_label": False,
        },
    }
    response = requests.post(HF_API_URL, headers=headers, json=payload)
    response.raise_for_status()
    return response.json()

def map_result(hf_response):
    """
    HuggingFace router can return either:
      - a dict:  { "labels": [...], "scores": [...], "sequence": "..." }
      - a list:  [{ "label": "...", "score": 0.9 }, ...]  (label/score per item)
    We handle both formats.
    """
    print("HuggingFace raw response:", hf_response)  

    # Format 1: list of {"label": ..., "score": ...} dicts (ranked)
    if isinstance(hf_response, list) and isinstance(hf_response[0], dict) and "label" in hf_response[0]:
        top_label = hf_response[0]["label"]
        top_score = hf_response[0]["score"]

    # Format 2: dict with "labels" and "scores" lists
    elif isinstance(hf_response, dict) and "labels" in hf_response:
        top_label = hf_response["labels"][0]
        top_score = hf_response["scores"][0]

    # Format 3: list wrapping a dict 
    elif isinstance(hf_response, list) and isinstance(hf_response[0], dict) and "labels" in hf_response[0]:
        top_label = hf_response[0]["labels"][0]
        top_score = hf_response[0]["scores"][0]

    else:
        raise ValueError(f"Unrecognised HuggingFace response format: {hf_response}")

    is_authentic = top_label == "authentic and trustworthy content"
    confidence = round(top_score * 100)

    category_map = {
        "misinformation or fake news":              "misinformation",
        "financial scam or fraud":                  "financial scam",
        "health misinformation":                    "health misinformation",
        "conspiracy theory":                        "conspiracy theory",
        "emotional manipulation or fear mongering": "emotional manipulation",
        "authentic and trustworthy content":        "authentic",
    }
    category = category_map.get(top_label, top_label)

    if is_authentic:
        reason = f"Post appears genuine with {confidence}% authenticity confidence."
    else:
        reason = f"Classified as '{category}' with {confidence}% confidence by the BART-MNLI model."

    return {
        "is_AI_generated": not is_authentic,
        "confidence": confidence,
        "category": category,
        "reason": reason,
    }


@app.route("/classify", methods=["POST"])
def classify():
    data = request.get_json()
    post_text = data.get("text", "")

    if not post_text:
        return jsonify({"error": "No text provided"}), 400

    try:
        hf_response = classify_with_huggingface(post_text)
        result = map_result(hf_response)
        return jsonify(result)

    except requests.exceptions.HTTPError as e:
        status = e.response.status_code if e.response else 500
        msg = e.response.text if e.response else str(e)
        if status == 503:
            return jsonify({"error": "Model is loading, please wait 20 seconds and try again."}), 503
        elif status == 401:
            return jsonify({"error": "Invalid HuggingFace token. Check HF_TOKEN in server.py."}), 401
        else:
            return jsonify({"error": f"HuggingFace API error {status}: {msg}"}), status

    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    print("✅ Classification server running at http://localhost:5000")
    print("   Model: facebook/bart-large-mnli (HuggingFace free tier)")
    app.run(port=5000, debug=True)