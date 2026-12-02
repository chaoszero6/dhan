"""
Train Dhan's on-device spend-category classifier and export it for LiteRT.

Contract (must match modules/spend-capture/.../OnDeviceAI.kt):
  input  float32[1, 128]  lower-cased text as code points, clipped 0..255, zero-padded
  output float32[1, N]    softmax over labels written to dhan_labels.txt (one per line, same order)

Data:
  * a synthetic set generated from Indian merchant names × SMS / UPI templates (below), plus
  * optional real examples you label yourself: data/labelled.csv with columns text,label
    (export from Dhan after correcting categories — never commit personal messages).

Usage:
  python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
  python train.py               # writes out/dhan_classifier.tflite + out/dhan_labels.txt
  cp out/* ../../modules/spend-capture/android/src/main/assets/
"""
import csv
import os
import random

import numpy as np
import tensorflow as tf

SEQ = 128
random.seed(7)

# Must be a subset of CATEGORIES keys in src/engine/budget.ts
MERCHANTS = {
    "food_delivery": ["swiggy", "zomato", "eatsure", "box8", "faasos", "dominos online", "zepto cafe"],
    "groceries": ["dmart", "bigbasket", "blinkit", "zepto", "jiomart", "reliance fresh", "more supermarket", "spencers", "ratnadeep", "nature basket", "kirana store", "swiggy instamart"],
    "dining": ["barbeque nation", "haldirams", "cafe coffee day", "starbucks", "mcdonalds", "kfc", "chai point", "paradise biryani", "saravana bhavan"],
    "fuel": ["indian oil", "iocl", "hpcl", "bharat petroleum", "bpcl", "shell", "nayara", "hp petrol pump"],
    "transport": ["uber", "ola", "rapido", "namma yatri", "irctc", "redbus", "metro card recharge", "fastag", "blusmart"],
    "shopping": ["amazon", "flipkart", "myntra", "ajio", "meesho", "nykaa", "tata cliq", "lifestyle", "westside", "decathlon", "ikea"],
    "utilities": ["bescom", "tata power", "adani electricity", "msedcl", "tneb", "bwssb", "mahanagar gas", "indane gas", "bharat gas", "electricity bill"],
    "mobile": ["jio recharge", "airtel", "vi recharge", "bsnl", "act fibernet", "hathway", "airtel xstream fiber"],
    "rent": ["nobroker rent", "rent payment", "house rent", "cred rent", "landlord"],
    "medical": ["apollo pharmacy", "medplus", "pharmeasy", "netmeds", "1mg", "practo", "hospital", "diagnostics", "dr lal pathlabs"],
    "education": ["school fees", "byjus", "unacademy", "vedantu", "college fees", "udemy", "coursera"],
    "insurance": ["lic premium", "hdfc life", "icici prudential", "star health", "niva bupa", "policybazaar", "acko", "digit insurance"],
    "emi": ["emi", "loan emi", "bajaj finance", "home loan", "nach debit loan", "hdb financial"],
    "entertainment": ["bookmyshow", "pvr", "inox", "netflix", "hotstar", "jiocinema", "spotify", "prime video", "sonyliv", "zee5"],
    "subscriptions": ["youtube premium", "google one", "icloud", "apple services", "linkedin premium", "chatgpt"],
    "travel": ["makemytrip", "goibibo", "indigo", "air india", "akasa", "cleartrip", "oyo", "airbnb", "yatra", "ixigo"],
    "personal_care": ["urban company", "naturals salon", "lakme salon", "green trends", "barber"],
    "investment": ["zerodha", "groww", "kuvera", "coin by zerodha", "upstox", "angel one", "bse star mf", "nps trust", "ppf deposit", "mutual fund sip"],
    "gold_scheme": ["tanishq", "kalyan jewellers", "malabar gold", "joyalukkas", "grt jewellers", "gold scheme instalment"],
    "household": ["maid salary", "cook salary", "laundry", "society maintenance", "mygate", "nobrokerhood"],
    "transfer": ["self transfer", "own account", "to savings a/c", "credit card bill payment", "cc bill"],
    "gadgets": ["croma", "reliance digital", "vijay sales", "apple store", "samsung store", "oneplus"],
    "gifts": ["ferns n petals", "igp gifts", "archies", "wedding gift", "shagun"],
    "other": ["payment to", "upi payment", "merchant", "pos purchase"],
}

TEMPLATES = [
    "Rs.{amt} debited from A/c XX{acct} on {date} to VPA {vpa}@ybl ({m}). UPI Ref {ref}. Not you? Call 1800",
    "INR {amt} spent on your credit card XX{acct} at {M} on {date}. Avl limit INR {bal}",
    "Sent Rs.{amt} from Kotak Bank AC X{acct} to {vpa}@okaxis on {date}. UPI Ref {ref}",
    "Your A/c XX{acct} is debited by Rs.{amt} on {date} for {M}. Avl Bal Rs.{bal}",
    "Paid ₹{amt} to {M}",
    "You paid ₹{amt} to {M} using UPI",
    "₹{amt} paid to {M} successfully",
    "Dear Customer, Rs {amt} debited for {M} via NACH. Ref {ref}",
    "Txn of INR {amt} done on card ending {acct} at {M}",
    "{M} payment of Rs. {amt} successful",
]


def synth(n_per_label=400):
    rows = []
    for label, names in MERCHANTS.items():
        for _ in range(n_per_label):
            m = random.choice(names)
            t = random.choice(TEMPLATES)
            text = t.format(
                amt=f"{random.randint(10, 50000)}.{random.randint(0, 99):02d}",
                acct=random.randint(1000, 9999),
                date=f"{random.randint(1, 28):02d}-{random.randint(1, 12):02d}-26",
                vpa=m.replace(" ", "").lower()[:12],
                ref=random.randint(10**11, 10**12 - 1),
                bal=random.randint(1000, 900000),
                m=m,
                M=m.upper() if random.random() < 0.5 else m.title(),
            )
            rows.append((text, label))
    return rows


def load_user():
    p = os.path.join("data", "labelled.csv")
    if not os.path.exists(p):
        return []
    with open(p, newline="", encoding="utf-8") as f:
        return [(r["text"], r["label"]) for r in csv.DictReader(f) if r["label"] in MERCHANTS]


def encode(text):
    v = np.zeros(SEQ, dtype=np.float32)
    for i, ch in enumerate(text.lower()[:SEQ]):
        v[i] = min(ord(ch), 255)
    return v


def main():
    labels = list(MERCHANTS.keys())
    rows = synth() + load_user() * 5  # weight real examples
    random.shuffle(rows)
    x = np.stack([encode(t) for t, _ in rows])
    y = np.array([labels.index(l) for _, l in rows])
    split = int(len(rows) * 0.9)

    inp = tf.keras.Input(shape=(SEQ,), dtype=tf.float32, name="text_codes")
    h = tf.keras.layers.Lambda(lambda t: tf.cast(t, tf.int32))(inp)
    h = tf.keras.layers.Embedding(256, 32)(h)
    h = tf.keras.layers.Conv1D(96, 3, activation="relu", padding="same")(h)
    h = tf.keras.layers.Conv1D(96, 5, activation="relu", padding="same")(h)
    h = tf.keras.layers.GlobalMaxPooling1D()(h)
    h = tf.keras.layers.Dropout(0.2)(h)
    h = tf.keras.layers.Dense(64, activation="relu")(h)
    out = tf.keras.layers.Dense(len(labels), activation="softmax", name="probs")(h)
    model = tf.keras.Model(inp, out)
    model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    model.fit(x[:split], y[:split], validation_data=(x[split:], y[split:]), epochs=8, batch_size=64)

    conv = tf.lite.TFLiteConverter.from_keras_model(model)
    conv.optimizations = [tf.lite.Optimize.DEFAULT]  # dynamic-range int8 weights, ~150 KB
    os.makedirs("out", exist_ok=True)
    with open("out/dhan_classifier.tflite", "wb") as f:
        f.write(conv.convert())
    with open("out/dhan_labels.txt", "w") as f:
        f.write("\n".join(labels) + "\n")
    print("wrote out/dhan_classifier.tflite and out/dhan_labels.txt")


if __name__ == "__main__":
    main()
