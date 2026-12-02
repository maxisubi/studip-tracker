#!/usr/bin/env python3
"""
Stud.IP Sync & Telegram Push Script (Uni Göttingen / 2FA-compatible)

Liest automatisch:
1. Stud.IP iCal-Abo-Link (Termine, Fristen, Veranstaltungen)
2. Stud.IP E-Mail-Benachrichtigungen über IMAP (Ankündigungen, neue Dateien, Aufgaben, Rundmails)

Speichert alle Einträge in data/items.json (für die GitHub-Pages Web-App)
und verschickt Telegram-Push-Nachrichten bei neuen Einträgen und vor Fristen.

Keine externen Python-Pakete nötig (nur Standardbibliothek).
"""

from __future__ import annotations

import email
from email.header import decode_header
from email.utils import parsedate_to_datetime
import hashlib
import html
import imaplib
import json
import os
import re
import ssl
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
ITEMS_FILE = DATA_DIR / "items.json"
STATE_FILE = DATA_DIR / "notified.json"

MODULES = [
    {
        "name": "Mathematik für Wirtschaftswissenschaften",
        "code": "MATHE",
        "emoji": "🔴",
        "keywords": [
            "mathe",
            "mathematik",
            "wirtschaftsmathe",
            "wirtschaftswissenschaften",
            "analysis",
            "lineare algebra",
        ],
    },
    {
        "name": "Informatik 1",
        "code": "INF1",
        "emoji": "🔵",
        "keywords": ["informatik 1", "informatik i", "inf1", "inf 1", "informatik"],
    },
    {
        "name": "Grundlagen der Digitalisierung und digitalen Transformation",
        "code": "DIGI",
        "emoji": "🟣",
        "keywords": [
            "digitalisierung",
            "digitale transformation",
            "digitalen transformation",
            "gddt",
            "digi",
        ],
    },
    {
        "name": "Einführung in das betriebswirtschaftliche Denken",
        "code": "BWL",
        "emoji": "🟡",
        "keywords": [
            "betriebswirtschaftliche denken",
            "betriebswirtschaft",
            "bwl",
            "ebwd",
        ],
    },
]

CATEGORY_EMOJI = {
    "Abgabe": "📄",
    "Anmeldung": "📝",
    "Termin": "📅",
    "Ankündigung": "📢",
}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def short_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:16]


def match_module(text: str) -> dict:
    lower = text.lower()
    for mod in MODULES:
        if mod["name"].lower() in lower or any(kw in lower for kw in mod["keywords"]):
            return mod
    return {"name": "Stud.IP Allgemein", "code": "STUD", "emoji": "⚪", "keywords": []}


def detect_category(text: str, default: str = "Termin") -> str:
    lower = text.lower()
    if re.search(r"anmeld|einschreib|registrier|prüfungsanmeldung|klausuranmeldung|rückmeldung", lower):
        return "Anmeldung"
    if re.search(r"abgabe|übungsblatt|übungsserie|hausaufgabe|aufgabe|submission|deadline|quiz|projekt|vips", lower):
        return "Abgabe"
    if re.search(r"ankündigung|news|neue datei|dateibereich|hochgeladen|ausfall|raumänderung|folien|rundmail", lower):
        return "Ankündigung"
    return default


def clean_whitespace(text: str) -> str:
    text = html.unescape(text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def decode_mime_header(value: str | None) -> str:
    if not value:
        return ""
    parts = decode_header(value)
    out = []
    for raw, enc in parts:
        if isinstance(raw, bytes):
            out.append(raw.decode(enc or "utf-8", errors="replace"))
        else:
            out.append(str(raw))
    return "".join(out).strip()


def extract_german_due_date(text: str) -> str:
    """Versucht ein deutsches Fristdatum wie '15.12.2026 23:59' aus Mailtext zu erkennen."""
    pattern = re.compile(
        r"(?:bis(?:\s+zum)?|frist|abgabe|termin|am)\s*[:\-]?\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:[^\d\n]{0,12}(\d{1,2}):(\d{2}))?",
        re.IGNORECASE,
    )
    m = pattern.search(text)
    if not m:
        return ""
    day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if year < 100:
        year += 2000
    hour = int(m.group(4)) if m.group(4) else 23
    minute = int(m.group(5)) if m.group(5) else 59
    try:
        # Lokale deutsche Zeit (CET/CEST grob als UTC+1; für exakte Termine liefert iCal UTC)
        dt = datetime(year, month, day, hour, minute, tzinfo=timezone(timedelta(hours=1)))
        return iso_utc(dt)
    except ValueError:
        return ""


def parse_ics_date(val: str) -> datetime | None:
    clean = val.strip()
    m = re.match(r"^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?", clean)
    if not m:
        return None
    y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    h = int(m.group(4)) if m.group(4) else 23
    mi = int(m.group(5)) if m.group(5) else 59
    s = int(m.group(6)) if m.group(6) else 0
    is_utc = m.group(7) == "Z"
    tz = timezone.utc if is_utc else timezone(timedelta(hours=1))
    try:
        return datetime(y, mo, d, h, mi, s, tzinfo=tz).astimezone(timezone.utc)
    except ValueError:
        return None


def fetch_ical_items(ical_url: str) -> list[dict]:
    if not ical_url:
        return []

    print("[iCal] Lade Stud.IP-Kalender...")
    req = urllib.request.Request(
        ical_url,
        headers={"User-Agent": "StudIP-Tracker/1.0"},
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = resp.read().decode("utf-8", errors="replace")

    unfolded = re.sub(r"\r?\n[ \t]", "", raw)
    blocks = unfolded.split("BEGIN:VEVENT")[1:]
    cutoff_past = now_utc() - timedelta(days=7)
    cutoff_future = now_utc() + timedelta(days=120)
    items: list[dict] = []

    for block in blocks:
        body = block.split("END:VEVENT")[0]
        uid = summary = dt_start = dt_end = desc = location = categories = ""

        for line in body.splitlines():
            if ":" not in line:
                continue
            key, val = line.split(":", 1)
            key_base = key.split(";", 1)[0].upper()
            val = val.strip()
            if key_base == "UID":
                uid = val
            elif key_base == "SUMMARY":
                summary = val.replace("\\,", ",").replace("\\;", ";")
            elif key_base == "DTSTART":
                dt_start = val
            elif key_base == "DTEND":
                dt_end = val
            elif key_base == "DESCRIPTION":
                desc = val.replace("\\n", " ").replace("\\,", ",")
            elif key_base == "LOCATION":
                location = val.replace("\\,", ",")
            elif key_base == "CATEGORIES":
                categories = val

        due_dt = parse_ics_date(dt_start) or parse_ics_date(dt_end)
        if not summary or not due_dt:
            continue
        if due_dt < cutoff_past or due_dt > cutoff_future:
            continue

        combined = f"{summary} {categories} {desc}"
        mod = match_module(combined)
        cat = detect_category(combined, default="Termin")

        notes_parts = []
        if location:
            notes_parts.append(f"Ort: {location}")
        if desc:
            notes_parts.append(clean_whitespace(desc)[:200])

        item_id = f"ical-{short_hash(uid or f'{summary}|{iso_utc(due_dt)}')}"
        items.append(
            {
                "id": item_id,
                "title": summary,
                "module": mod["name"],
                "category": cat,
                "due": iso_utc(due_dt),
                "createdAt": iso_utc(now_utc()),
                "notes": " · ".join(notes_parts),
                "source": "ical",
                "done": False,
            }
        )

    print(f"[iCal] {len(items)} relevante Termine gefunden.")
    return items


def extract_email_body(msg: email.message.Message) -> str:
    plain_parts = []
    html_parts = []
    if msg.is_multipart():
        for part in msg.walk():
            ctype = part.get_content_type()
            disp = str(part.get("Content-Disposition") or "")
            if "attachment" in disp.lower():
                continue
            payload = part.get_payload(decode=True)
            if not payload:
                continue
            charset = part.get_content_charset() or "utf-8"
            text = payload.decode(charset, errors="replace")
            if ctype == "text/plain":
                plain_parts.append(text)
            elif ctype == "text/html":
                html_parts.append(text)
    else:
        payload = msg.get_payload(decode=True)
        if payload:
            charset = msg.get_content_charset() or "utf-8"
            text = payload.decode(charset, errors="replace")
            if msg.get_content_type() == "text/html":
                html_parts.append(text)
            else:
                plain_parts.append(text)

    if plain_parts:
        return "\n".join(plain_parts).strip()
    if html_parts:
        return clean_whitespace("\n".join(html_parts))
    return ""


def fetch_imap_items(host: str, user: str, password: str, folder: str = "INBOX") -> list[dict]:
    if not (host and user and password):
        return []

    print(f"[IMAP] Verbinde mit {host} ({folder})...")
    items: list[dict] = []
    since_str = (now_utc() - timedelta(days=14)).strftime("%d-%b-%Y")

    ctx = ssl.create_default_context()
    with imaplib.IMAP4_SSL(host, 993, ssl_context=ctx) as mail:
        mail.login(user, password)
        mail.select(folder, readonly=True)
        status, data = mail.search(None, f'(SINCE "{since_str}")')
        if status != "OK" or not data or not data[0]:
            print("[IMAP] Keine aktuellen Mails gefunden.")
            return []

        msg_nums = data[0].split()[-60:]  # Maximal die letzten 60 Mails prüfen
        for num in msg_nums:
            status, msg_data = mail.fetch(num, "(RFC822)")
            if status != "OK" or not msg_data or not isinstance(msg_data[0], tuple):
                continue

            msg = email.message_from_bytes(msg_data[0][1])
            sender = decode_mime_header(msg.get("From"))
            subject = decode_mime_header(msg.get("Subject")) or "(Ohne Betreff)"
            msg_id = msg.get("Message-ID") or f"{sender}|{subject}|{msg.get('Date')}"
            body = extract_email_body(msg)

            combined_check = f"{sender} {subject} {body[:400]}".lower()
            is_studip = any(
                token in combined_check
                for token in [
                    "stud.ip",
                    "studip",
                    "uni-goettingen",
                    "ecampus",
                    "mathematik für wirtschaftswissenschaften",
                    "informatik 1",
                    "digitalisierung und digitalen transformation",
                    "betriebswirtschaftliche denken",
                ]
            )
            if not is_studip:
                continue

            date_hdr = msg.get("Date")
            try:
                created_dt = parsedate_to_datetime(date_hdr).astimezone(timezone.utc) if date_hdr else now_utc()
            except Exception:
                created_dt = now_utc()

            combined_full = f"{subject}\n{body}"
            mod = match_module(combined_full)
            cat = detect_category(combined_full, default="Ankündigung")
            due_iso = extract_german_due_date(body) if cat in ("Abgabe", "Anmeldung", "Termin") else ""

            clean_subject = re.sub(r"^\[?Stud\.?IP\]?\s*[:\-]?\s*", "", subject, flags=re.IGNORECASE).strip()
            if re.search(r"neue datei|dateibereich|hochgeladen", combined_full.lower()) and "datei" not in clean_subject.lower():
                clean_subject = f"Neue Datei: {clean_subject}"

            preview = clean_whitespace(body)[:240]
            item_id = f"mail-{short_hash(msg_id)}"

            items.append(
                {
                    "id": item_id,
                    "title": clean_subject[:120],
                    "module": mod["name"],
                    "category": cat,
                    "due": due_iso,
                    "createdAt": iso_utc(created_dt),
                    "notes": preview,
                    "source": "mail",
                    "done": False,
                }
            )

    print(f"[IMAP] {len(items)} Stud.IP-Mails verarbeitet.")
    return items


def send_telegram(token: str, chat_id: str, text: str) -> bool:
    if not (token and chat_id):
        return False
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = urllib.parse.urlencode(
        {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": "true",
        }
    ).encode("utf-8")
    req = urllib.request.Request(url, data=payload, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status == 200
    except Exception as exc:
        print(f"[Telegram] Fehler beim Senden: {exc}", file=sys.stderr)
        return False


def format_de_date(iso_str: str) -> str:
    if not iso_str:
        return ""
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        dt_de = dt.astimezone(timezone(timedelta(hours=1)))
        return dt_de.strftime("%d.%m.%Y, %H:%M Uhr")
    except Exception:
        return iso_str


def format_telegram_item(item: dict, header: str) -> str:
    mod = match_module(item.get("module", ""))
    cat = item.get("category", "Ankündigung")
    cat_emoji = CATEGORY_EMOJI.get(cat, "📌")
    title = html.escape(item.get("title", ""))
    notes = html.escape((item.get("notes") or "")[:180])
    due_line = f"\n🕒 <b>Frist/Termin:</b> {format_de_date(item['due'])}" if item.get("due") else ""
    notes_line = f"\n💬 {notes}" if notes else ""
    app_url = os.environ.get("APP_URL", "").strip()
    link_line = f'\n\n🔗 <a href="{html.escape(app_url)}">Im Stud.IP Tracker öffnen</a>' if app_url else ""

    return (
        f"<b>{header}</b>\n"
        f"{mod['emoji']} <b>{mod['code']}</b> · {cat_emoji} {html.escape(cat)}\n"
        f"<b>{title}</b>"
        f"{due_line}"
        f"{notes_line}"
        f"{link_line}"
    )


def load_json(path: Path, default):
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return default


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    ical_url = os.environ.get("STUDIP_ICAL_URL", "").strip()
    imap_host = os.environ.get("IMAP_HOST", "imap.gmail.com").strip()
    imap_user = os.environ.get("IMAP_USER", "").strip()
    imap_pass = os.environ.get("IMAP_PASS", "").strip()
    imap_folder = os.environ.get("IMAP_FOLDER", "INBOX").strip() or "INBOX"
    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

    existing_doc = load_json(ITEMS_FILE, {"mode": "demo", "updatedAt": "", "items": []})
    existing_items = {it["id"]: it for it in existing_doc.get("items", []) if isinstance(it, dict) and it.get("id")}

    first_run = not STATE_FILE.exists()
    state = load_json(STATE_FILE, {"seen_ids": [], "reminded_24h": [], "reminded_2h": []})
    seen_ids = set(state.get("seen_ids", []))
    reminded_24h = set(state.get("reminded_24h", []))
    reminded_2h = set(state.get("reminded_2h", []))

    fetched: list[dict] = []
    if ical_url:
        try:
            fetched.extend(fetch_ical_items(ical_url))
        except Exception as exc:
            print(f"[iCal] Fehler: {exc}", file=sys.stderr)

    if imap_user and imap_pass:
        try:
            fetched.extend(fetch_imap_items(imap_host, imap_user, imap_pass, imap_folder))
        except Exception as exc:
            print(f"[IMAP] Fehler: {exc}", file=sys.stderr)

    if not ical_url and not (imap_user and imap_pass):
        print("[Sync] Noch keine Stud.IP-Secrets gesetzt (STUDIP_ICAL_URL / IMAP_USER). Beende ohne Änderungen.")
        return

    new_items: list[dict] = []
    for item in fetched:
        if item["id"] in existing_items:
            # Bestehendes createdAt behalten, Rest aktualisieren
            item["createdAt"] = existing_items[item["id"]].get("createdAt", item["createdAt"])
        else:
            new_items.append(item)
        existing_items[item["id"]] = item

    # Alte Einträge (> 30 Tage alt) aufräumen
    cutoff = now_utc() - timedelta(days=30)
    merged_list = []
    for it in existing_items.values():
        ref_str = it.get("due") or it.get("createdAt")
        try:
            ref_dt = datetime.fromisoformat(ref_str.replace("Z", "+00:00"))
            if ref_dt < cutoff:
                continue
        except Exception:
            pass
        merged_list.append(it)

    merged_list.sort(key=lambda x: (x.get("due") or "9999-12-31", x.get("createdAt") or ""))

    # Telegram-Benachrichtigungen senden
    if first_run:
        for it in merged_list:
            seen_ids.add(it["id"])
        if tg_token and tg_chat:
            send_telegram(
                tg_token,
                tg_chat,
                f"✅ <b>Stud.IP Tracker verbunden!</b>\n"
                f"Es wurden <b>{len(merged_list)}</b> Einträge synchronisiert. "
                f"Ab jetzt bekommst du hier automatisch Bescheid bei neuen Ankündigungen, Dateien, Terminen &amp; Fristen.",
            )
    else:
        for it in new_items:
            if it["id"] not in seen_ids:
                if tg_token and tg_chat:
                    send_telegram(tg_token, tg_chat, format_telegram_item(it, "🆕 Neu in Stud.IP"))
                seen_ids.add(it["id"])

        # Frist-Erinnerungen (24h und 2h vorher)
        now = now_utc()
        for it in merged_list:
            if not it.get("due"):
                continue
            try:
                due_dt = datetime.fromisoformat(it["due"].replace("Z", "+00:00"))
            except Exception:
                continue
            hours_left = (due_dt - now).total_seconds() / 3600.0
            if 0 < hours_left <= 2.2 and it["id"] not in reminded_2h:
                if tg_token and tg_chat:
                    send_telegram(tg_token, tg_chat, format_telegram_item(it, "🚨 In unter 2 Stunden fällig!"))
                reminded_2h.add(it["id"])
                reminded_24h.add(it["id"])
            elif 2.2 < hours_left <= 24.5 and it["id"] not in reminded_24h:
                if tg_token and tg_chat:
                    send_telegram(tg_token, tg_chat, format_telegram_item(it, "⏰ Erinnerung: in unter 24 Stunden"))
                reminded_24h.add(it["id"])

    save_json(
        ITEMS_FILE,
        {
            "mode": "live",
            "updatedAt": iso_utc(now_utc()),
            "items": merged_list,
        },
    )
    save_json(
        STATE_FILE,
        {
            "seen_ids": sorted(seen_ids)[-500:],
            "reminded_24h": sorted(reminded_24h)[-500:],
            "reminded_2h": sorted(reminded_2h)[-500:],
        },
    )
    print(f"[Sync] Fertig! {len(merged_list)} Einträge gespeichert ({len(new_items)} neu).")


if __name__ == "__main__":
    main()
