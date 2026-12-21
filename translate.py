"""Incremental offline translation of Domnika's public, sanitized advertisement text.

Release offline-v2.1. OPUS-MT by Helsinki-NLP (CC BY 4.0)
https://github.com/Helsinki-NLP/OPUS-MT-train
https://creativecommons.org/licenses/by/4.0/
English to Russian uses the OPUS-MT model converted to CT2 by Sams200.
Model registry: https://github.com/argosopentech/argospm-index
Inference is local. The only network requests are for the Argos models and the
repository's own changes. Keys are the first 16 hex digits of a SHA256 digest
of the exact UTF-8 details string used by the site, before text normalization.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile

LANGS = ["en", "ru", "pl", "de", "ro", "bg"]
OUT = Path("translations")
PUBLISH = "--publish" in sys.argv
MODELS = {}
BUDGET = 48 * 60
START = time.monotonic()


def key(raw):
    # WHATWG TextEncoder replaces unpaired UTF-16 surrogate codepoints.
    return hashlib.sha256(raw.encode("utf-16", "surrogatepass").decode("utf-16", "replace")
                          .encode()).hexdigest()[:16]


def clean(s):
    s = re.sub(r"<[^>]*>|https?://\S+|www\.\S+|\S+@\S+|(?:\+?\d[ ().-]*){8,}", " ", s)
    s = re.sub(r"(?:\b(?:тел\.?|моб\.?|phone|e-?mail|whatsapp|viber|за контакти|за огледи|контакти|брокер за контакт)\s*[:.+]|\b(?:реф\.?|ref\.?|оферта №|код на обявата)\s*[:№.# ]*\d).*", "", s, flags=re.I)
    s = re.sub(r"(?i)\b(?:тухла|тухлен[аои]?|brick(?:work)?|панел|епк)\b[ ,]*", "", s)
    s = re.sub(r"(\s+|[*#_]+)", " ", s).strip(" ;:-.,/|")
    if len(s) < 8 or not re.search("[a-zа-я]{3}", s, re.I):
        return ""
    # Normalize Bulgarian shorthand so the model reads actual room counts.
    s = re.sub(r"(?i)(\d+)\s*кв\.?\s*м\.?(?![а-я])", r"\1 m²", s)
    s = re.sub(r"(?i)(\d+)\s*[-–]?\s*(?:ви|ри|ти|ми|и)\s*ет\.", r"етаж \1", s)
    s = re.sub(r"(?i)\bет\.(?=\s*\d)", "етаж ", s)
    s = re.sub(r"(?i)\bтец\b", "централно отопление", s)
    s = re.sub(r"(?i)\bж\.\s*к\.", "квартал ", s)
    s = re.sub(r"(?i)(тухла|тухлен[аои]?|brick(?:work)?s?)(?=\W|$)", "", s)
    return s[:850].strip()


def source(s):
    return "bg" if re.search("[а-я]{2,}", s, re.I) else "en"


def load_rows():
    rows = json.loads(Path("homes.json").read_text())
    rows.sort(key=lambda x: (-int(x.get("first", 0)), -int(x.get("checked", 0))))
    catalog = {}
    for row in rows:
        raw = row.get("details", "")
        if not isinstance(raw, str) or not raw or row.get("n") in (6, 7):
            continue
        s = clean(raw)
        if s:
            catalog[key(raw)] = (source(s), s)
    return catalog


def revised():
    f = OUT / "OPUS-MT.txt"
    return f.exists() and "v2.1" in f.read_text()


def existing(lang):
    if lang == "ru" and not revised():
        return {}
    path = OUT / (lang + ".json")
    return json.loads(path.read_text()) if path.exists() else {}


def check(rows):
    changed = False
    for lang in LANGS:
        wanted = {k for k, (src, _) in rows.items() if src != lang}
        old = set(existing(lang))
        print(lang, "to translate", len(wanted - old), "retired", len(old - wanted))
        changed |= old != wanted
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            print("changed=" + ("yes" if changed else "no"), file=f)


class LegacyBPE:
    def __init__(self, file):
        from subword_nmt.apply_bpe import BPE
        from sacremoses import MosesTokenizer, MosesDetokenizer
        self.tokenizer = MosesTokenizer(lang="en")
        self.detok = MosesDetokenizer(lang="pl")
        with file.open() as codes:
            self.bpe = BPE(codes)

    def encode(self, sentences, **_):
        return [self.bpe.segment_tokens(self.tokenizer.tokenize(s)) for s in sentences]

    def decode(self, pieces):
        return self.detok.detokenize(" ".join(pieces).replace("@@ ", "").split())


def opus_ru():
    import ctranslate2
    import sentencepiece
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        try:
            url = "https://object.pouta.csc.fi/OPUS-MT-models/en-ru/opus-2020-01-16.zip"
            archive = root / "opus.zip"
            subprocess.run(["curl", "--max-time", "65", "--proto", "=https", "-fsSL", url,
                            "-o", str(archive)], check=True)
            with ZipFile(archive) as z:
                for info in z.infolist():
                    if info.filename.endswith((".npz", ".yml", ".spm")):
                        z.extract(info, folder)
            npz = next(x for x in root.rglob("*.npz") if "best" not in x.name and "decoder" not in x.name)
            vocabs = list(root.rglob("*vocab*yml"))
            assert len(vocabs) == 1
            ctranslate2.converters.MarianConverter(str(npz), [str(vocabs[0])] * 2).convert(
                str(root / "ct2"), quantization="int8")
            enc = next(root.rglob("*en.spm"))
            dec = next(root.rglob("*ru.spm"))
            model_path = root / "ct2"
        except Exception as e:
            print("Using OPUS-MT preconverted weights", str(e)[:110])
            base = "https://huggingface.co/Sams200/opus-mt-en-ru/resolve/main/"
            for name in ("config.json", "model.bin", "source.spm", "target.spm", "shared_vocabulary.json"):
                subprocess.run(["curl", "--retry", "2", "--max-time", "105", "--proto", "=https",
                                "-fsSL", base + name, "-o", str(root / name)], check=True)
            enc, dec = root / "source.spm", root / "target.spm"
            model_path = root
        tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(enc))
        decoder = sentencepiece.SentencePieceProcessor(model_file=str(dec))
        engine = ctranslate2.Translator(str(model_path), device="cpu", compute_type="int8",
                                       inter_threads=1, intra_threads=4)
        needs_eos = not json.loads((model_path / "config.json").read_text()).get("add_source_eos", False)
        return tokenizer, engine, "", decoder, needs_eos


def model(src, dst):
    import ctranslate2
    import sentencepiece
    pair = src + "_" + dst
    if pair in MODELS:
        return MODELS[pair]
    if pair == "en_ru":
        MODELS[pair] = opus_ru()
        return MODELS[pair]
    version = "1_3" if pair == "en_de" else "1_9"
    link = "https://argos-net.com/v1/translate-" + pair + "-" + version + ".argosmodel"
    print("Loading local weights", pair)
    with tempfile.TemporaryDirectory() as folder:
        archive = Path(folder) / "model.zip"
        subprocess.run(["curl", "--retry", "2", "--max-time", "105", "--proto", "=https",
                        "-fsSL", link, "-o", str(archive)], check=True)
        with ZipFile(archive) as z:
            # Use raw package data only, never execute package code.
            for info in z.infolist():
                name = info.filename
                if name.endswith(("/metadata.json", "/sentencepiece.model", "/bpe.model")) or "/model/" in name:
                    z.extract(info, folder)
        root = next(Path(folder).glob("*/metadata.json")).parent
        metadata = json.loads((root / "metadata.json").read_text())
        assert metadata["from_code"] == src and metadata["to_code"] == dst
        prefix = metadata.get("target_prefix", "")
        tok = (LegacyBPE(root / "bpe.model") if (root / "bpe.model").exists() else
               sentencepiece.SentencePieceProcessor(model_file=str(root / "sentencepiece.model")))
        translator = ctranslate2.Translator(str(root / "model"), device="cpu", compute_type="int8",
                                           inter_threads=1, intra_threads=4)
        MODELS[pair] = tok, translator, prefix, tok, False
    return MODELS[pair]


def pieces(text):
    # Keep numbers, currency, abbreviations and decimal points intact.
    while len(text) > 215:
        start = max(text.rfind(x, 82, 215) for x in (". ", "; ", "! ", "? "))
        if start < 0:
            start = text.rfind(" ", 80, 215)
        if start < 0:
            start = 213
        yield text[:start+1].strip()
        text = text[start+1:].strip()
    if text:
        yield text


def translate(items, src, dst):
    if not items:
        return {}
    tok, mt, prefix, decoder, eos = model(src, dst)
    sentences = {k: list(pieces(text)) for k, text in items.items()}
    unique = list(dict.fromkeys(piece for a in sentences.values() for piece in a))
    batch = tok.encode(unique, out_type=str)
    if eos:
        batch = [ids + ["</s>"] for ids in batch]
    results = mt.translate_batch(batch, target_prefix=[[prefix]] * len(batch) if prefix else None,
                                 beam_size=2 if dst == "ru" else 1, max_batch_size=1700, batch_type="tokens",
                                 max_input_length=230, max_decoding_length=230, repetition_penalty=1.07)
    table = {}
    for s, result in zip(unique, results):
        ids = result.hypotheses[0]
        if prefix and ids[:1] == [prefix]:
            ids = ids[1:]
        value = decoder.decode(ids).replace("▁", " ").strip()
        value = re.sub(r"(\b.{3,28}?\b)(?:\s*\1){3,}", r"\1", value)
        if src == "bg":
            value = re.sub(r"(?i)\b(one|two|three|four|five|\d)[ -]bedroom(?=\s+apartment|\s+flat|[,.]|$)", r"\1-room", value)
        value = re.sub(r"(?<=\d)\s*([mм])2\b", r" \1²", value).strip(" ,")
        if (re.search(r"(.{1,10})\1{4,}", value) or not value or "<unk>" in value or "@" in value or "://" in value
                or re.search(r"\d{8,}", value) or len(value) > 4 * len(s) + 30):
            value = ""
        table[s] = value
    out = {}
    for k, parts in sentences.items():
        if all(table[x] for x in parts):
            out[k] = " ".join(table[x] for x in parts)
    return out


def publish(translations):
    OUT.mkdir(exist_ok=True)
    credit = OUT / "OPUS-MT.txt"
    credit.write_text("Pipeline v2.1. Russian text generated locally with OPUS-MT by Helsinki-NLP. "
                      "English to Russian model and other OPUS-MT models licensed CC BY 4.0.\n"
                      "https://github.com/Helsinki-NLP/OPUS-MT-train\n"
                      "https://creativecommons.org/licenses/by/4.0/\n")
    paths = [str(credit)]
    for lang, data in translations.items():
        f = OUT / (lang + ".json")
        paths.append(str(f))
        f.write_text(json.dumps(data, sort_keys=True, indent=0, ensure_ascii=False) + "\n")
    if not PUBLISH:
        return
    subprocess.run(["git", "add", "--"] + paths, check=True)
    if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode == 0:
        return
    subprocess.run(["git", "commit", "-m", "Refresh localized descriptions"], check=True)
    for _ in range(3):
        if subprocess.run(["git", "push", "origin", "HEAD:main"]).returncode == 0:
            return
        subprocess.run(["git", "pull", "--rebase", "origin", "main"], check=True)
    raise RuntimeError("Concurrent change: could not publish")


def main():
    rows = load_rows()
    if "--check" in sys.argv:
        return check(rows)
    maps = {lang: {k: s for k, s in existing(lang).items() if k in rows and rows[k][0] != lang}
            for lang in LANGS}
    if not revised():
        publish(maps)
    todo = [k for k, (src, text) in rows.items() if any(k not in maps[l] and l != src for l in LANGS)]
    errors = set()
    for batch, ids in enumerate([todo[:70]] + [todo[i:i+650] for i in range(70, len(todo), 650)]):
        if not ids:
            break
        for lang in LANGS:
            if time.monotonic() - START > BUDGET:
                publish(maps)
                print("Partial progress saved. Remaining entries will be processed on the next run.")
                return
            if lang in errors:
                continue
            inputs = {}
            for k in ids:
                src, s = rows[k]
                if k in maps[lang] or src == lang:
                    continue
                value = s if src == "en" or lang == "en" else maps["en"].get(k)
                if value:
                    if src == "bg" and lang != "en":
                        value = re.sub(r"(?i)\b(one|two|three|four|five|\d)[ -]bedroom(?=\s+apartment|\s+flat|[,.]|$)", r"\1-room", value)
                    inputs[k] = value
            if inputs:
                try:
                    results = translate(inputs, "bg" if lang == "en" else "en", lang)
                    maps[lang].update(results)
                    print(lang, len(results), "new translations, total", len(maps[lang]))
                except Exception as e:
                    errors.add(lang)
                    print("::warning::" + lang + " translator unavailable: " + str(e)[:230])
            if batch == 0 and lang == "ru":
                publish(maps)
        publish(maps)
    if not todo:
        publish(maps)
    if errors:
        raise SystemExit("Missing language models: " + ",".join(sorted(errors)))


if __name__ == "__main__":
    main()
