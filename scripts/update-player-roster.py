import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROSTER_PATH = Path("players.json")
STATUS_URL = "https://api.mcstatus.io/v2/status/java/play.alliummc.online?query=true"


def read_roster():
    try:
        data = json.loads(ROSTER_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = {"players": [], "updatedAt": None}
    if not isinstance(data, dict):
        data = {"players": [], "updatedAt": None}
    if not isinstance(data.get("players"), list):
        data["players"] = []
    return data


def player_key(player):
    uuid = str(player.get("uuid") or "").replace("-", "").lower()
    return uuid or str(player.get("name") or "").strip().casefold()


def main():
    request = urllib.request.Request(
        STATUS_URL,
        headers={"User-Agent": "AlliumPlayerRoster/1.0 (+https://alliummc.online)"}
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        status = json.load(response)

    observed = status.get("players", {}).get("list") or []
    if not status.get("online") or not isinstance(observed, list):
        print("Server offline or no public player sample; roster unchanged.")
        return

    roster = read_roster()
    by_key = {player_key(p): p for p in roster["players"] if isinstance(p, dict) and player_key(p)}
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    added = 0
    renamed = 0

    for item in observed:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name_clean") or item.get("name_raw") or "").strip()
        if not name:
            continue
        uuid = str(item.get("uuid") or "").strip()
        key = uuid.replace("-", "").lower() or name.casefold()
        if key in by_key:
            player = by_key[key]
            if uuid and not player.get("uuid"):
                player["uuid"] = uuid
            if player.get("name") != name:
                previous = player.setdefault("previousNames", [])
                old_name = player.get("name")
                if old_name and old_name not in previous:
                    previous.append(old_name)
                player["name"] = name
                renamed += 1
            continue
        player = {"name": name, "firstSeen": now}
        if uuid:
            player["uuid"] = uuid
        roster["players"].append(player)
        by_key[key] = player
        added += 1

    if not added and not renamed:
        print("No new players observed; roster unchanged.")
        return

    roster["players"].sort(key=lambda p: str(p.get("name", "")).casefold())
    roster["updatedAt"] = now
    ROSTER_PATH.write_text(json.dumps(roster, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Recorded {added} new player(s); updated {renamed} renamed account(s).")


if __name__ == "__main__":
    main()
