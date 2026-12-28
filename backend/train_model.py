import csv
import json
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

BASE_DIR = Path(__file__).resolve().parent
INDIAN_DATA_PATH = BASE_DIR / "data" / "scam_dataset.csv"
UCI_DATA_PATH = BASE_DIR / "data" / "SMSSpamCollection"
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "scam_model.joblib"
METRICS_PATH = MODELS_DIR / "metrics.json"


def load_datasets():
    texts, labels, sample_weights = [], [], []
    uci_count = 0
    indian_count = 0

    # 1. Real public benchmark: UCI SMS Spam Collection (5,574 real labeled messages)
    if UCI_DATA_PATH.exists():
        for line in UCI_DATA_PATH.read_text(encoding="utf-8", errors="replace").splitlines():
            if "\t" not in line:
                continue
            raw_label, msg = line.split("\t", 1)
            msg = msg.strip()
            if not msg:
                continue
            texts.append(msg)
            labels.append("scam" if raw_label.strip().lower() == "spam" else "safe")
            sample_weights.append(1.0)
            uci_count += 1

    # 2. Curated Indian scam & genuine bank/OTP examples (weighted higher for India relevance)
    if INDIAN_DATA_PATH.exists():
        with INDIAN_DATA_PATH.open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                txt = row["text"].strip()
                lbl = row["label"].strip().lower()
                if txt and lbl in ("scam", "safe"):
                    texts.append(txt)
                    labels.append(lbl)
                    sample_weights.append(6.0)
                    indian_count += 1

    return texts, labels, sample_weights, uci_count, indian_count


def main():
    texts, labels, weights, uci_count, indian_count = load_datasets()

    X_train, X_test, y_train, y_test, w_train, _ = train_test_split(
        texts, labels, weights, test_size=0.20, random_state=42, stratify=labels
    )

    pipeline = Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    ngram_range=(1, 2),
                    max_features=12000,
                    sublinear_tf=True,
                ),
            ),
            ("clf", LogisticRegression(C=4.0, max_iter=600, class_weight="balanced")),
        ]
    )

    pipeline.fit(X_train, y_train, clf__sample_weight=w_train)
    preds = pipeline.predict(X_test)
    acc = accuracy_score(y_test, preds)
    report = classification_report(y_test, preds, output_dict=True)
    cm = confusion_matrix(y_test, preds, labels=["safe", "scam"]).tolist()

    scam_p = report["scam"]["precision"]
    scam_r = report["scam"]["recall"]
    scam_f1 = report["scam"]["f1-score"]
    tn, fp = cm[0][0], cm[0][1]
    fpr = round((fp / max(1, tn + fp)) * 100, 2)

    metrics = {
        "accuracy": round(acc * 100, 1),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "total_samples": len(texts),
        "uci_real_samples": uci_count,
        "indian_curated_samples": indian_count,
        "dataset_source": "UCI SMS Spam Collection (public benchmark) + curated Indian scam/bank examples",
        "scam_precision": round(scam_p * 100, 1),
        "scam_recall": round(scam_r * 100, 1),
        "scam_f1": round(scam_f1 * 100, 1),
        "false_positive_rate": fpr,
        "safe_precision": round(report["safe"]["precision"] * 100, 1),
        "safe_recall": round(report["safe"]["recall"] * 100, 1),
        "confusion_matrix": {"labels": ["safe", "scam"], "matrix": cm},
    }

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    # Retrain final deployed model on all data after recording honest unseen test metrics
    pipeline.fit(texts, labels, clf__sample_weight=weights)
    joblib.dump(pipeline, MODEL_PATH)

    print("Training complete!")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
