
# edom_utils.py
# Fungsi untuk memprediksi topik komentar EDOM.

import json
import os
import re

def siapkan_teks_model(teks, mask):
    t = re.sub(r"\[(nim|nama)\]", " ", str(teks).lower())

    if mask:
        pola = r"\b(?:" + "|".join(
            map(re.escape, mask)
        ) + r")\b"

        t = re.compile(pola, flags=re.I).sub(" ", t)

    return " ".join(t.split())


def prediksi_topik(daftar_teks, folder_model="model"):
    import joblib
    from sentence_transformers import SentenceTransformer
    from sklearn.preprocessing import normalize

    path_config = os.path.join(
        folder_model, "config_model.json"
    )

    with open(path_config, encoding="utf-8") as f:
        cfg = json.load(f)

    kmeans = joblib.load(
        os.path.join(folder_model, "kmeans_topik.joblib")
    )

    # Gunakan model lokal jika tersedia.
    lokal = os.path.join(folder_model, "embedder")

    embedder = SentenceTransformer(
        lokal if os.path.isdir(lokal)
        else cfg["model_embedding"]
    )

    teks = [
        siapkan_teks_model(t, cfg["kata_disamarkan"])
        for t in daftar_teks
    ]

    # Komentar terlalu pendek tidak dipaksakan masuk cluster.
    ada = [
        i for i, b in enumerate(teks)
        if len(b.split()) >= 2
    ]

    hasil = [
        {"cluster": None, "topik": None}
        for _ in teks
    ]

    if ada:
        embedding = embedder.encode(
            [teks[i] for i in ada],
            convert_to_numpy=True
        )

        embedding = normalize(
            embedding,
            norm="l2"
        )

        prediksi = kmeans.predict(embedding)

        for i, label in zip(ada, prediksi):
            label = int(label)

            hasil[i]["cluster"] = label
            hasil[i]["topik"] = cfg["nama_topik"].get(
                str(label),
                "Topik " + str(label)
            )

    return hasil
