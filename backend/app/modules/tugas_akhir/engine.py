"""Inference ringan. Semua parameter diambil dari indeks hasil ekspor offline."""
import json
import math
import re
import sys
import unicodedata
from array import array
from collections import Counter
from zipfile import ZipFile

NON_KETUA_PENGUJI_KEYS = frozenset({
    "muhammad irwan syahib",
    "ryan rinaldi hadistio",
})


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return " ".join(re.sub(r"[^a-z0-9\s]", " ", s.lower()).split())


def words(text):
    tokens = re.findall(r"(?u)\b\w\w+\b", text.lower())
    return tokens + [a + " " + b for a, b in zip(tokens, tokens[1:])]


def chars(text):
    for word in text.split():
        w = " " + word + " "
        for size in range(2, 5):
            for i in range(len(w) - size + 1):
                yield w[i:i + size]
            if size >= len(w):
                break


def tfidf(tokens, vocab, sublinear=True):
    weighted = {}
    for t, count in Counter(tokens).items():
        if t in vocab:
            i, idf = vocab[t]
            weighted[i] = (1 + math.log(count) if sublinear else count) * idf
    length = math.sqrt(sum(x*x for x in weighted.values())) or 1
    return {i: x/length for i, x in weighted.items()}


class Matrix:
    """CSC dengan kolom fitur. Hanya baca kolom yang ada di kueri."""
    def __init__(self, z, key):
        def load(ext, fmt):
            data = array(fmt)
            data.frombytes(z.read(key + "." + ext))
            if sys.byteorder != "little":
                data.byteswap()
            return data
        self.ptr = load("ptr", "I")
        self.row = load("row", "I")
        self.val = load("val", "d")

    def dot(self, vector, size):
        out = [0.] * size
        ptr, row, val = self.ptr, self.row, self.val
        for i, x in vector.items():
            for j in range(ptr[i], ptr[i+1]):
                out[row[j]] += x * val[j]
        return out


def scale(values):
    if max(values) - min(values) < 1e-10:
        return [0.] * len(values)
    avg = sum(values) / len(values)
    std = math.sqrt(sum((x-avg)**2 for x in values)/len(values))
    return [1 / (1 + math.exp((avg-x)/std)) for x in values]


def fuse(columns, cfg):
    # Peringkat rata-rata untuk skor kembar, seperti scipy.rankdata.
    votes = [0.] * len(columns[0])
    for values in columns:
        if max(values) - min(values) <= 1e-10:
            continue
        order = sorted(values, reverse=True)
        for i, v in enumerate(values):
            rank = order.index(v) + (order.count(v)+1)/2
            votes[i] += 1 / (cfg["k_rrf"] + rank)
    rrf = scale(votes)
    w = cfg["w_rrf"]
    return [w*r + (1-w)*(.4*t + .3*p + .3*b)
            for r, t, p, b in zip(rrf, *map(scale, columns[:3]))]


class Engine:
    def __init__(self, path):
        with ZipFile(path) as z:
            self.m = m = json.loads(z.read("metadata.json"))
            if m["format"] != 1:
                raise ValueError("Versi indeks tidak didukung.")
            self.mat = {k: Matrix(z, k) for k in ("mw", "mc", "prof", "bm", "bp")}
        self.keys, self.groups = m["keys"], m["kk"]
        self.stop = set(m["stop"])
        self.overlap = [set(t) for t in m.pop("overlap")]
        self.ignore = self.stop | {"sistem", "aplikasi", "metode", "model"}

    def predict(self, title):
        c = self.m["clf"]
        x = tfidf(words(title), c["vocab"], False)
        scores = [b + sum(row[i]*v for i,v in x.items()) for row,b in zip(c["coef"],c["bias"])]
        return c["classes"][scores.index(max(scores))]

    def features(self, text):
        m = self.m
        cfg = m["cfg"]
        n, k = m["n"], len(self.keys)
        orig = norm(text).split()
        extra = [m["exp"][t] for t in orig if t in m["exp"]]
        toks = orig + " ".join(extra).split()
        q = " ".join([t for t in toks if t not in self.stop] or toks)
        qw, qc = tfidf(words(q), m["tw"]), tfidf(chars(q), m["tc"])
        word = self.mat["mw"].dot(qw, n)
        char = self.mat["mc"].dot(qc, n)
        w = cfg["w_word"]
        tf = [w*a + (1-w)*b for a,b in zip(word,char)]
        bm_query = {m["terms"][t]: 1.0 for t in sorted(set(q.split())) if t in m["terms"]}
        bm = self.mat["bm"].dot(bm_query, n)

        def aggregate(scores, mean=0):
            out = []
            for ix in m["idx"]:
                vals = [scores[i] for i in ix]
                top = sorted(vals, reverse=True)[:cfg["top_k_agg"]]
                out.append((1-mean)*sum(top)/max(1,len(top)) +
                           mean*sum(vals)/(len(ix)+cfg["shrinkage"]))
            return out
        return [aggregate(tf, cfg["alpha_mean"]), self.mat["prof"].dot(qw, k),
                aggregate(bm), self.mat["bp"].dot(bm_query, k)]

    def rank(self, features, group=None):
        ids = [i for i,g in enumerate(self.groups) if not group or g == group]
        scores = fuse([[col[i] for i in ids] for col in features], self.m["cfg"])
        return dict(zip(ids, scores))

    def recommend(self, title, abstract="", role="P1", p1="", p2="", kbk="",
                  top_k=5, filter_quota=True, balance=.25, prioritize_homebase=True,
                  loads_override=None, caps_override=None):
        if not norm(title):
            raise ValueError("Isi judul dengan huruf atau angka.")
        if role not in ("P1", "P2", "Penguji"):
            raise ValueError("Peran tidak valid.")
        if role != "P1" and p1 not in self.keys:
            raise ValueError("Pilih pembimbing pertama.")
        if role == "Penguji" and (p2 not in self.keys or p1 == p2):
            raise ValueError("Pilih dua pembimbing yang berbeda.")
        if kbk and kbk not in self.groups:
            raise ValueError("KBK tidak dikenal.")
        if type(top_k) is not int or not 3 <= top_k <= 10 or type(filter_quota) is not bool:
            raise ValueError("Periksa batas kandidat (3–10) dan filter kuota.")
        if type(prioritize_homebase) is not bool:
            raise ValueError("Periksa opsi prioritas homebase.")
        if type(balance) not in (int,float) or not 0 <= balance <= .5:
            raise ValueError("Bobot pemerataan harus antara 0 dan 0,5.")
        exclude = {"P1": set(), "P2": {p1}, "Penguji": {p1,p2}}[role]
        predicted = self.predict(title)
        group = (kbk or predicted) if role == "P1" else None
        text = title + " " + abstract
        features = self.features(text)
        scores = self.rank(features, group)
        cap_default = (caps_override or self.m["capacity"]).get(role, self.m["capacity"][role])
        caps = self.m.get("capacities") or {}
        hb_map = self.m.get("homebase") or {}
        loads_src = loads_override if loads_override is not None else self.m["loads"]
        tokens = set(norm(text).split()) - self.ignore
        rows = []
        for i, relevance in scores.items():
            key = self.keys[i]
            used = int(loads_src.get(key, {}).get(role, 0))
            if caps_override is not None:
                cap_i = int(caps_override.get(role, cap_default))
            else:
                cap_i = int(caps.get(key, self.m["capacity"]).get(role, cap_default))
            is_hb = bool(hb_map.get(key, True))
            if key in exclude or (filter_quota and used >= cap_i):
                continue
            left = max(0, cap_i - used)
            over = max(0, used - cap_i)
            score = (1 - balance) * relevance + balance * (left / cap_i if cap_i else 0)
            rows.append(dict(
                key=key,
                Dosen=self.m["names"][key],
                Homebase="Homebase TI" if is_hb else "Nonbase",
                Homebase_TI=is_hb,
                KBK=self.groups[i],
                Kapasitas=cap_i,
                Terpakai=used,
                Sisa=left,
                Over=over,
                Penuh=used >= cap_i,
                Status_Kuota="Over" if over > 0 else ("Penuh" if used >= cap_i else "Tersedia"),
                Relevansi=round(relevance, 6),
                Skor=round(score, 6),
                Irisan=", ".join(sorted(tokens & self.overlap[i])[:6]),
            ))
        if role == "Penguji":
            max_score = max((float(r["Skor"]) for r in rows), default=0.0) or 1.0
            max_used = max((int(r["Terpakai"]) for r in rows), default=0)
            load_denom = float(max(cap_default, max_used, 8))

            def _ketua_composite(r):
                s_norm = float(r["Skor"]) / max_score if max_score > 0 else 0.0
                l_fac = max(0.0, 1.0 - (int(r["Terpakai"]) / load_denom))
                return round(0.60 * s_norm + 0.40 * l_fac, 6)

            for r in rows:
                r["Skor_Ketua"] = _ketua_composite(r)
                r["Bisa_Ketua"] = r["key"] not in NON_KETUA_PENGUJI_KEYS

            rows.sort(key=lambda r: (
                r["Penuh"],
                r["KBK"] != predicted,
                (not r["Homebase_TI"]) if prioritize_homebase else False,
                -r["Skor_Ketua"],
                r["Terpakai"],
                -r["Skor"],
                r["key"],
            ))
            ketua_pick = next((r for r in rows if r["Bisa_Ketua"]), None)
            if ketua_pick is not None:
                top_rows = [ketua_pick] + [r for r in rows if r["key"] != ketua_pick["key"]][: max(0, top_k - 1)]
            else:
                top_rows = rows[:top_k]
            for idx, r in enumerate(top_rows):
                r["Peran_Penguji"] = "Ketua Penguji" if (idx == 0 and r["Bisa_Ketua"]) else "Anggota Penguji"
            return dict(predicted=predicted, group=group, role=role, capacity=cap_default,
                        rows=top_rows, available=len(rows),
                        weak=not any(max(col)>0 for col in features[:3]))
        else:
            rows.sort(key=lambda r: (
                r["Penuh"],
                (not r["Homebase_TI"]) if prioritize_homebase else False,
                -r["Skor"],
                r["key"],
            ))
        return dict(predicted=predicted, group=group, role=role, capacity=cap_default,
                    rows=rows[:top_k], available=len(rows),
                    weak=not any(max(col)>0 for col in features[:3]))
