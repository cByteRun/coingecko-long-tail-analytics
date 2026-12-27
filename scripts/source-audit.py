"""Offline reference audit. Standard library only; no Token Pulse calculation imports."""
import hashlib
import json
import math
import re
import subprocess
from collections import Counter
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AUDIT = ROOT / "validation/source-audit"
MANIFEST = AUDIT / "inputs.sha256"


def read(path):
    return json.loads((ROOT / path).read_bytes())


def verify(manifest=MANIFEST):
    paths = set()
    for line in manifest.read_text().splitlines():
        digest, name = line.split("  ", 1)
        actual = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
        if actual != digest:
            raise ValueError(f"SHA-256 mismatch: {name}")
        if name in paths:
            raise ValueError(f"Duplicate manifest input: {name}")
        paths.add(name)
    return paths


def decimal(value):
    return Decimal(str(value)) if value is not None else None


def expected_first_read(attrs, as_of):
    # v0.14 first observation, with no eligible Golden setup or trade sample.
    tx = attrs.get("transactions", {})
    day, six = tx.get("h24", {}), tx.get("h6", {})
    sides = [decimal(day.get(key)) for key in ("buys", "sells")]
    count = sum(value or 0 for value in sides) if any(value is not None for value in sides) else None
    wallets = decimal(day.get("unique_traders"))
    buyers, sellers = (decimal(day.get(key)) for key in ("buyers", "sellers"))
    vol = attrs.get("volume_usd", {})
    v24, v6 = decimal(vol.get("h24")), decimal(vol.get("h6"))
    reserve = decimal(attrs.get("reserve_in_usd"))
    created = attrs.get("pool_created_at")
    age = (datetime.fromisoformat(as_of) - datetime.fromisoformat(created)).total_seconds() / 3600 if created else None

    def ratio(numerator, denominator):
        return numerator / denominator if numerator is not None and denominator and denominator > 0 else None

    overlap = max(0, buyers + sellers - wallets) if wallets and buyers is not None and sellers is not None else None
    share = ratio(decimal(six.get("unique_traders")), wallets)
    volume_share = ratio(v6, v24)
    expansion = (age is not None and age >= 24 and wallets is not None and wallets >= 5
                 and share is not None and volume_share is not None)
    readings = [
        ("repetition", ratio(count, wallets), 6, True),
        ("cycling", ratio(overlap, wallets), Decimal(".5"), True),
        ("concentration", None, Decimal(".7"), True),
        ("turnover", ratio(v24, reserve), 10, True),
        ("noExpansion", share if expansion else None, Decimal(".7"),
         expansion and volume_share >= Decimal(".25")),
    ]
    signals = [{"key": key, "value": value, "hit": gate and value is not None and value >= cutoff}
               for key, value, cutoff, gate in readings]
    score = sum(signal["hit"] for signal in signals)
    if reserve is None or count is None:
        state, code = "Unknown", "UNKNOWN_NO_DATA"
    elif not count:
        state, code = "Dormant", "DORMANT"
    elif reserve < 1000:
        state, code = "Unknown", "UNKNOWN_THIN_RESERVE"
    elif count < 10:
        state, code = "Unknown", "UNKNOWN_FEW_TRADES"
    elif score >= 3:
        state, code = "Zombie", "ZOMBIE"
    elif age is not None and age >= 24 and v6 is not None and v24 is not None and v6 >= v24 and v6 > 0 and share is not None and share >= Decimal(".4"):
        state, code = "Reviving", "REVIVING"
    else:
        state, code = "Alive", "ALIVE"
    return {"state": state, "code": "STATE_" + code, "score": score, "signals": signals}


def expected_pool(mint, body, as_of):
    eligible = []
    for row in body["data"]:
        if row["relationships"]["base_token"]["data"]["id"] != "solana_" + mint:
            continue
        attrs = row["attributes"]
        if row["id"] != "solana_" + attrs["address"]:
            raise ValueError("Pool ID disagrees with address")
        reserve = decimal(attrs.get("reserve_in_usd"))
        tx = attrs.get("transactions", {}).get("h24", {})
        eligible.append((reserve, tx, attrs["address"], attrs))
    if not eligible:
        return None
    eligible.sort(key=lambda entry: entry[0] or Decimal(0), reverse=True)
    floor = (eligible[0][0] or Decimal(0)) / 20
    reserve, tx, pool, attrs = next(
        (entry for entry in eligible if (entry[0] or 0) >= floor
         and sum(entry[1].get(side) or 0 for side in ("buys", "sells")) > 0),
        eligible[0],
    )
    compared = [entry for entry in eligible if entry[2] != pool
                and sum(entry[1].get(side) or 0 for side in ("buys", "sells")) > 0]
    all_reserve = sum(value for value in [reserve, *(entry[0] for entry in compared[:2])] if value and value > 0)
    ladder = [{"usd": usd, "share": usd / reserve if reserve and reserve > 0 else None,
               "level": "Unknown" if reserve is None or reserve <= 0 else
               "High" if reserve >= usd * 10 else "Medium" if 35 * reserve >= 100 * usd else "Low"}
              for usd in (100, 1000, 10000, 100000)]
    depth = {"mainReserve": reserve if reserve and reserve > 0 else None,
             "allReserve": all_reserve or None, "ladder": ladder}
    share = 1000 / reserve if reserve and reserve > 0 else None
    level = ("Unknown" if share is None else "High" if reserve >= 10000
             else "Medium" if 35 * reserve >= 100000 else "Low")
    buyers, sellers, total = [tx.get(key) for key in ("buyers", "sellers", "unique_traders")]
    sides = None
    if all(value is not None for value in (buyers, sellers, total)) and total > 0:
        if max(buyers, sellers) <= total <= buyers + sellers:
            sides = {"both": buyers + sellers - total, "buyOnly": total - sellers,
                     "sellOnly": total - buyers}
    return {"pool": pool, "reserve": float(reserve) if reserve is not None else None,
            "exit": {"usd": 1000, "share": float(share) if share is not None else None, "level": level},
            "sides": sides, "depth": depth, "classification": expected_first_read(attrs, as_of)}


def expected_grade(lock, grade):
    if grade["lock"] != lock["id"] or grade["horizon"] not in (24, 48):
        raise ValueError("Grade does not identify a registered horizon")
    hours = (datetime.fromisoformat(grade["gradedAt"]) -
             datetime.fromisoformat(lock["snapshotAsOf"])).total_seconds() / 3600
    if not grade["horizon"] <= hours <= grade["horizon"] + 12:
        raise ValueError("Grade is outside the registered window")
    later = {row["mint"]: row for row in grade["tokens"]}
    locked = {row["mint"]: row for row in lock["tokens"]}
    if len(later) != len(grade["tokens"]) or len(locked) != len(lock["tokens"]) or later.keys() != locked.keys():
        raise ValueError("Grade or lock has duplicate, missing or unregistered mints")
    totals = Counter()
    for mint, row in locked.items():
        state = row["state"]
        totals[state, "locked"] += 1
        outcome = later[mint]
        reserve = decimal(outcome["reserveUsd"])
        swaps = outcome["trades24h"]
        if reserve is None and swaps != 0:
            continue
        totals[state, "read"] += 1
        before = decimal(row["metrics"]["reserveUsd"])
        if swaps == 0 or (reserve is not None and
                          (reserve < 1000 or (before and before > 0 and 2 * reserve <= before))):
            totals[state, "faded"] += 1
    states = ["Alive", "Declining", "Zombie", "Dormant", "Reviving"]
    if lock["rules"] != "F1":
        states.append("Golden")
    return [{"state": state, **{key: totals[state, key] for key in ("locked", "read", "faded")}}
            for state in states]


def expected_flow(case):
    current, earlier = case["metrics"], case["flowBefore"]["metrics"]
    elapsed = (datetime.fromisoformat(case["snapshot"]["asOf"]) -
               datetime.fromisoformat(case["flowBefore"]["asOf"])).total_seconds() / 3600
    same_pool = earlier["pool"] == current["pool"]
    before = decimal(earlier["reserveUsd"])
    now = decimal(current["reserveUsd"])
    change = (now - before) / before if same_pool and before and before > 0 and now is not None else None
    level = ("Unknown" if change is None else "Inflow" if change >= Decimal(".10")
             else "Outflow" if change <= Decimal("-.10") else "Steady")
    price, depth, lp = None, None, None
    price_before, price_now = decimal(earlier["priceUsd"]), decimal(current["priceUsd"])
    if (change is not None and case["token"]["dex"] in {"pumpswap", "raydium", "raydium-cp"}
            and price_before and price_before > 0 and price_now and price_now > 0):
        # For constant product, R²/P scales with the invariant. Compare its square roots.
        price = (price_now / price_before).sqrt() - 1
        depth = (now * now / price_now / (before * before / price_before)).sqrt() - 1
        lp = "added" if depth >= Decimal(".05") else "removed" if depth <= Decimal("-.05") else None
    return {"window": 5 <= elapsed <= 7, "level": level, "change": change,
            "price": price, "depth": depth, "lp": lp}


def expected_backing(metrics, flow):
    reserve = decimal(metrics["reserveUsd"])
    volume = decimal(metrics.get("volume", {}).get("h24"))
    price_led = flow["depth"] is not None and abs(flow["depth"]) < Decimal(".05")
    if flow["lp"] == "removed":
        verdict, code = "LP removed", "BACK_LP_REMOVED"
    elif flow["level"] == "Outflow":
        verdict, code = "Draining", "BACK_OUTFLOW_PRICE" if price_led else "BACK_OUTFLOW"
    elif reserve and volume is not None and volume >= 10 * reserve:
        verdict, code = "Thin for its volume", "BACK_THIN"
    elif flow["level"] == "Unknown":
        verdict, code = "Not read", "BACK_UNREAD"
    elif flow["lp"] == "added" or (flow["level"] == "Inflow" and not price_led):
        verdict, code = "Filling", "BACK_INFLOW"
    elif flow["level"] == "Inflow":
        verdict, code = "Price-led", "BACK_INFLOW_PRICE"
    else:
        verdict, code = "Steady", "BACK_STEADY"
    return {"verdict": verdict, "code": code}


def control_outcomes(paths):
    lock_path = "validation/source-audit/control-lock.json"
    if lock_path not in paths:
        raise ValueError("Control lock is absent from the manifest")
    lock = read(lock_path)
    lock_digest = hashlib.sha256((ROOT / lock_path).read_bytes()).hexdigest()
    source_path = f"validation/source-audit/{lock['sourceFile']}"
    baseline = read(source_path)
    if (source_path not in paths or
            hashlib.sha256((ROOT / source_path).read_bytes()).hexdigest() != lock["sourceSha256"]):
        raise ValueError("Control baseline SHA-256 mismatch")
    selected = {row["mint"]: expected_pool(row["mint"], row["body"], row["receivedAt"]) for row in baseline["requests"]}
    locked = lock["pools"]
    if lock["asOf"] != max(row["receivedAt"] for row in baseline["requests"]) or (
        len(locked) != len(selected) or
        set(selected) != {row["mint"] for row in locked} or
        len(locked) != len({row["pool"] for row in locked}) or
        any((row["pool"], row["reserveUsd"], row["exit"]) !=
            (selected[row["mint"]]["pool"], selected[row["mint"]]["reserve"], selected[row["mint"]]["exit"]["level"])
            for row in locked)
    ):
        raise ValueError("Control lock does not match its baseline pool selection")
    output = []
    for horizon in lock["horizons"]:
        opens = datetime.fromisoformat(lock["asOf"]) + timedelta(hours=horizon)
        closes = opens + timedelta(hours=lock["graceHours"])
        outcome = {"horizon": horizon, "opens": opens.isoformat(), "closes": closes.isoformat(), "locked": len(locked)}
        captures = sorted(AUDIT.glob(f"control-h{horizon}-*.json"))
        if not captures:
            outcome["status"] = "missed" if datetime.now(timezone.utc) > closes else "pending"
            output.append(outcome)
            continue
        if len(captures) != 1:
            raise ValueError(f"Multiple captures for registered horizon: {horizon}")
        artifact = captures[0]
        name = artifact.name
        digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
        if name != f"control-h{horizon}-{digest}.json":
            raise ValueError(f"Follow-up SHA-256 mismatch: {name}")
        capture = json.loads(artifact.read_bytes())
        expected_path = "/onchain/networks/solana/pools/multi/" + ",".join(row["pool"] for row in locked)
        if (capture["path"] != expected_path or capture["query"] != {"include": "base_token,dex"} or
                capture["lockSha256"] != lock_digest or capture["horizon"] != horizon or
                not opens <= datetime.fromisoformat(capture["requestedAt"]) <=
                datetime.fromisoformat(capture["receivedAt"]) <= closes):
            raise ValueError(f"Outcome does not match the registered window or lock: {name}")
        raw = capture["body"]["data"]
        by_pool = {row["attributes"]["address"]: row for row in raw}
        if len(raw) != len(by_pool):
            raise ValueError(f"Duplicate CoinGecko pool address: {name}")
        rules = lock["outcome"]
        rows = []
        for entry in locked:
            row = by_pool.get(entry["pool"])
            reserve, swaps = None, None
            if row and row["id"] == f"solana_{entry['pool']}" and (
                    row["relationships"]["base_token"]["data"]["id"] == f"solana_{entry['mint']}"):
                reserve = decimal(row["attributes"].get("reserve_in_usd"))
                tx = row["attributes"].get("transactions", {}).get("h24", {})
                buys, sells = tx.get("buys"), tx.get("sells")
                if all(type(count) is int and count >= 0 for count in (buys, sells)):
                    swaps = buys + sells
            faded, exit_high = None, None
            if reserve is not None and reserve.is_finite() and reserve >= 0 and swaps is not None:
                faded = ((rules["zeroSwapsAlsoFades"] and swaps == 0) or reserve < rules["fadeReserveFloorUsd"]
                         or reserve <= decimal(entry["reserveUsd"]) * (1 - decimal(rules["fadeReserveDrop"])))
                exit_high = reserve > 0 and decimal(rules["positionUsd"]) <= reserve * decimal(rules["exitHighMaxShare"])
            rows.append({"mint": entry["mint"], "pool": entry["pool"], "faded": faded, "exitHigh": exit_high})
        outcome.update(status="graded", read=sum(row["faded"] is not None for row in rows),
                       faded=sum(row["faded"] is True for row in rows),
                       exitHigh=sum(row["exitHigh"] is True for row in rows), rows=rows)
        output.append(outcome)
    return output



def panel_evidence(catalog):
    reports = []
    flow_pairs = []
    case_reserves = []
    for path in sorted(AUDIT.glob("panel-lock-*.json")):
        lock = checked_artifact(path)
        protocol = checked_artifact(AUDIT / lock["protocol"]["file"], lock["protocol"]["digest"])
        if set(protocol["rules"]) != {key.upper() for key in catalog}:
            raise ValueError("Panel protocol and MATH_SPEC IDs differ")
        baseline = checked_artifact(AUDIT / lock["baseline"]["file"], lock["baseline"]["digest"])
        if baseline["asOf"] != lock["asOf"]:
            raise ValueError("Panel lock and baseline times differ")
        failures = panel_capture(lock, baseline)
        case_inputs = lock.get("caseInputs", [])
        baseline_pools = pinned_pools(baseline) if case_inputs else {}
        frozen_cases = []
        for entry in case_inputs:
            if not re.fullmatch(r"\d{2}-[a-z0-9-]+\.json", entry["file"]):
                raise ValueError("Invalid frozen case filename")
            case = checked_artifact(ROOT / "validation/cases" / entry["file"], entry["digest"])
            if (entry["mint"], entry["pool"]) != (case["token"]["mint"], case["token"]["pool"]):
                raise ValueError("Case identity disagrees with panel lock")
            frozen_cases.append(case)
        if frozen_cases and set((entry["mint"], entry["pool"]) for entry in case_inputs) != {
                (entry["mint"], entry["pool"]) for entry in lock["pools"]}:
            raise ValueError("Case panel pool coverage disagrees with its lock")
        if frozen_cases:
            case_reserves.extend(case_panel_reserves(frozen_cases, baseline_pools, baseline, path.name, 0))
        horizons = []
        for key, grace in lock["windows"].items():
            horizon = int(key)
            opens = datetime.fromisoformat(lock["asOf"]) + timedelta(hours=horizon)
            closes = opens + timedelta(hours=grace)
            matched = []
            for candidate in sorted(AUDIT.glob(f"panel-h{horizon}-*.json")):
                batch = checked_artifact(candidate)
                if batch["lock"] != path.name:
                    continue
                if batch["horizon"] != horizon or not (
                    opens <= datetime.fromisoformat(batch["startedAt"]) <= datetime.fromisoformat(batch["asOf"]) <= closes
                ):
                    raise ValueError("Panel capture outside the registered window")
                failed = panel_capture(lock, batch)
                if frozen_cases:
                    case_reserves.extend(case_panel_reserves(frozen_cases, baseline_pools, batch, path.name, horizon))
                pair_count = None
                if horizon == 5:
                    pairs = paired_pool_flows(lock, baseline, batch)
                    flow_pairs.extend(pairs)
                    pair_count = len(pairs)
                matched.append({"file": candidate.name, "failedRequests": failed,
                                "flowPairs": pair_count,
                                "flowUnread": None if pair_count is None else len(lock["pools"]) - pair_count})
            horizons.append({"horizon": horizon, "opens": opens.isoformat(), "closes": closes.isoformat(),
                             "captures": matched, "status": "captured" if matched else
                             "missed" if datetime.now(timezone.utc) > closes else "pending"})
        reports.append({"lock": path.name, "baselineFailedRequests": failures, "horizons": horizons})
    return reports, flow_pairs, case_reserves


def pinned_pools(batch):
    result = {}
    for capture in batch["results"]:
        if capture["id"].split("/")[0] != "pinned":
            continue
        for row in capture.get("body", {}).get("data", []):
            address = row["attributes"]["address"]
            mint = row["relationships"]["base_token"]["data"]["id"]
            key = (mint, address)
            if key in result or row["id"] != "solana_" + address:
                raise ValueError("Inconsistent pinned pool identity")
            result[key] = (row, capture["receivedAt"])
    return result


def case_panel_reserves(cases, baseline, capture, lock, horizon):
    current = pinned_pools(capture)
    results = []
    for case in cases:
        key = ("solana_" + case["token"]["mint"], case["token"]["pool"])
        before = baseline.get(key)
        after = current.get(key)
        position = expected_case_exit(case)["holder"]["holderValueUsd"]
        results.append({"id": case["id"], "lock": lock, "horizon": horizon,
                        "before": before[0]["attributes"].get("reserve_in_usd") if before else None,
                        "beforeAt": before[1] if before else None,
                        "now": after[0]["attributes"].get("reserve_in_usd") if after else None,
                        "position": float(position) if position is not None else None})
    return results


def paired_pool_flows(lock, baseline, later):
    old, new = pinned_pools(baseline), pinned_pools(later)
    pairs = []
    for row in lock["pools"]:
        mint, pool = row["mint"], row["pool"]
        key = ("solana_" + mint, pool)
        if key not in old or key not in new:
            continue
        old_row, old_at = old[key]
        new_row, new_at = new[key]
        elapsed = (datetime.fromisoformat(new_at) - datetime.fromisoformat(old_at)).total_seconds() / 3600
        if not 5 <= elapsed <= 7:
            continue
        before, current = [
            {"pool": pool, "reserveUsd": float(reserve) if reserve is not None else None,
             "priceUsd": float(price) if price is not None else None}
            for item in (old_row, new_row)
            for reserve, price in [(decimal(item["attributes"].get("reserve_in_usd")),
                                    decimal(item["attributes"].get("base_token_price_usd")))]
        ]
        dex = new_row["relationships"]["dex"]["data"]["id"]
        if dex != old_row["relationships"]["dex"]["data"]["id"] or not (before["reserveUsd"] or 0) > 0 or current["reserveUsd"] is None:
            continue
        pairs.append({"id": f"panel/{mint}/{new_at}", "token": {"mint": mint, "pool": pool, "dex": dex},
                      "snapshot": {"asOf": new_at}, "metrics": current,
                      "flowBefore": {"asOf": old_at, "metrics": before}})
    return pairs


def checked_artifact(path, digest=None):
    data = path.read_bytes()
    expected = digest or path.stem.rsplit("-", 1)[-1]
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"SHA-256 mismatch: {path.name}")
    return json.loads(data)


def panel_capture(lock, batch):
    if batch["source"] != "CoinGecko" or batch["mode"] != lock["mode"]:
        raise ValueError("Panel capture source differs from the lock")
    if len(batch["results"]) != len(lock["requests"]):
        raise ValueError("Panel capture omitted registered requests")
    failed = {}
    for result, request in zip(batch["results"], lock["requests"], strict=True):
        if any(result[key] != value for key, value in request.items()):
            raise ValueError("Panel capture request differs from the lock")
        if not batch["startedAt"] <= result["requestedAt"] <= result["receivedAt"] <= batch["asOf"]:
            raise ValueError("Panel request timestamps disagree with the capture")
        if "body" not in result:
            failed[result["id"]] = result["status"]
    return failed


def expected_trade_sample(body):
    return expected_sample({"wallet": attrs.get("tx_from_address"), "usd": attrs.get("volume_in_usd"),
                            "kind": attrs["kind"], "at": attrs["block_timestamp"]}
                           for row in body["data"] for attrs in [row["attributes"]])


def expected_sample(trades):
    totals = {}
    times = []
    for trade in trades:
        wallet = trade["wallet"]
        usd = decimal(trade["usd"])
        if not wallet or usd is None or usd <= 0:
            continue
        kind = trade["kind"]
        if kind not in ("buy", "sell"):
            raise ValueError(f"Unexpected CoinGecko trade direction: {kind}")
        totals.setdefault(wallet, Counter())[kind] += usd
        times.append(datetime.fromisoformat(trade["at"]))
    if not times:
        return {"window": None, "rows": []}
    volume = sum(counter.total() for counter in totals.values())
    rows = []
    for wallet, sides in sorted(totals.items(), key=lambda item: -item[1].total())[:8]:
        bought, sold = sides["buy"], sides["sell"]
        side = "even" if abs(bought - sold) <= Decimal(".05") * sides.total() else "buy" if bought > sold else "sell"
        rows.append({"wallet": wallet, "boughtUsd": bought, "soldUsd": sold, "side": side,
                     "share": sides.total() / volume})
    return {"window": {"from": min(times), "to": max(times), "trades": len(times), "wallets": len(totals),
                       "volumeUsd": volume, "complete": False}, "rows": rows}


def sample_matches(expected, actual):
    if isinstance(expected, Decimal):
        return isinstance(actual, (int, float)) and math.isclose(expected, actual, rel_tol=1e-12)
    if isinstance(expected, datetime):
        return expected == datetime.fromisoformat(actual)
    if isinstance(expected, dict):
        return isinstance(actual, dict) and expected.keys() == actual.keys() and all(
            sample_matches(value, actual[key]) for key, value in expected.items())
    if isinstance(expected, list):
        return isinstance(actual, list) and len(expected) == len(actual) and all(
            sample_matches(a, b) for a, b in zip(expected, actual, strict=True))
    return expected == actual


def exit_position(position, reserve):
    share = position / reserve if position is not None and reserve is not None and reserve > 0 else None
    level = ("Unknown" if share is None or share < 0 else "High" if share <= Decimal(".10")
             else "Medium" if share <= Decimal(".35") else "Low")
    return share, level


def expected_case_exit(case):
    reserve = decimal(case["metrics"]["reserveUsd"])
    holders = case["holders"]
    cap = decimal(holders["marketCapUsd"] if holders["marketCapUsd"] is not None else holders["fdvUsd"])
    position = None
    for row in holders["top"] or []:
        if re.search(r"\b(lp|pool|liquidity|amm|bonding curve|vault)\b", row["label"] or "", re.I):
            continue
        position = decimal(row["value"])
        if position is None and row["percentage"] is not None and cap:
            position = cap * decimal(row["percentage"]) / 100
        break
    if position is None and holders["top10Percent"] is not None and cap:
        position = cap * decimal(holders["top10Percent"]) / 1000
    share, level = exit_position(position, reserve)
    probe = Decimal(1000)
    probe_share, probe_level = exit_position(probe, reserve)
    previous = case.get("previous")
    comparison = None
    if previous and case["metrics"].get("pool") and previous["metrics"].get("pool") == case["metrics"]["pool"]:
        earlier = decimal(previous["metrics"]["reserveUsd"])
        if earlier and earlier > 0 and reserve and reserve > 0:
            holder_basis = position is not None and position > 0
            size = position if holder_basis else probe
            def side(value):
                fraction, band = exit_position(size, value)
                return {"reserveUsd": value, "share": fraction, "level": band}
            comparison = {"basis": "holder" if holder_basis else "reference", "positionUsd": size,
                          "before": side(earlier), "now": side(reserve)}
    return {"reference": {"usd": probe, "share": probe_share, "level": probe_level},
            "holder": {"level": level, "holderValueUsd": position, "shareOfReserve": share},
            "comparison": comparison}


def expected_margins(case):
    state = case["stored"]["state"]
    metrics = case["metrics"]
    volume6 = decimal(metrics["volume"]["h6"])
    volume24 = decimal(metrics["volume"]["h24"])
    reserve = decimal(metrics["reserveUsd"])
    high = decimal((case.get("previous") or {}).get("reserveHigh"))
    ratio = 4 * volume6 / volume24 if volume6 is not None and volume24 else None
    drop = reserve / high - 1 if high and reserve is not None else None
    volume_earlier = volume24 - volume6 if volume6 is not None and volume24 is not None else None
    rise = 3 * volume6 / volume_earlier if volume_earlier and volume_earlier > 0 else None
    wallets6, wallets24 = (decimal(metrics["wallets"][window]) for window in ("h6", "h24"))
    breadth = wallets6 / wallets24 if wallets6 is not None and wallets24 else None
    definitions = {
        "decay": (ratio, ".5"), "drop": (drop, "-.3"), "zombie": (case["stored"]["score"], "3"),
        "trades": (metrics["trades"]["h24"], "10"), "reserve": (reserve, "1000"),
        "recover": (ratio, ".75"), "rise": (rise, "2"), "wallets": (breadth, ".4"),
    }
    groups = {
        "Alive": ("decay", "drop", "zombie", "trades", "reserve"),
        "Declining": ("recover", "drop", "zombie", "trades"),
        "Reviving": ("rise", "wallets", "zombie", "trades"),
    }
    groups["Golden"] = groups["Alive"]
    displayed = {".5": "0.50×", "-.3": "−30%", "3": "3", "10": "10", "1000": "$1K",
                 ".75": "0.75×", "2": "2.0×", ".4": "40%"}
    rows = {}
    for key in groups.get(state, ()):
        value, raw_cutoff = definitions[key]
        cutoff = Decimal(raw_cutoff)
        room = (decimal(value) - cutoff) / abs(cutoff) if value is not None else None
        if room is not None and key == "zombie":
            room = -room
        past = room is not None and (room < 0 or (room == 0 and key in {"decay", "drop", "zombie"}))
        rows[key] = {"key": key, "cutoff": displayed[raw_cutoff], "room": room, "past": past, "nearest": False}
    readable = {key: row for key, row in rows.items() if row["room"] is not None}
    if state == "Declining":
        nearest = "drop" if readable.get("drop", {}).get("past") else "recover"
    else:
        eligible = [key for key in readable if state != "Reviving" or key in {"rise", "wallets"}]
        nearest = min(eligible, key=lambda key: readable[key]["room"], default=None)
    if nearest in readable:
        readable[nearest]["nearest"] = True
    return list(rows.values())


def audit():
    paths = verify()
    catalog = {row["id"].lower() for row in json.loads((ROOT / "validation/calculations.json").read_text())}
    coverage = json.loads((AUDIT / "coverage.json").read_text())
    if set(coverage) != {key.upper() for key in catalog}:
        raise ValueError("Audit coverage registry and MATH_SPEC IDs differ")
    panel_paths = verify(AUDIT / "panel.sha256")
    panel, flow_pairs, case_reserves = panel_evidence(catalog)
    if not panel or any(f"validation/source-audit/{entry['lock']}" not in panel_paths for entry in panel):
        raise ValueError("A panel lock is absent from the trusted manifest")
    responses = []
    trade_samples = []
    for entry in panel:
        lock = checked_artifact(AUDIT / entry["lock"])
        captures = [lock["baseline"]["file"]] + [
            capture["file"] for horizon in entry["horizons"] for capture in horizon["captures"]]
        for file in captures:
            for result in checked_artifact(AUDIT / file)["results"]:
                if "body" not in result:
                    continue
                kind, _, mint = result["id"].partition("/")
                if kind == "pool-list" and result["body"].get("data"):
                    responses.append({"mint": mint, "body": result["body"], "asOf": result["receivedAt"]})
                if kind == "trades":
                    trade_samples.append(result["body"])
    for path in sorted(paths):
        if "/controls/recordings/" in path:
            capture = read(path)
            responses.extend({"mint": mint, "body": body, "asOf": capture["recordedAt"]}
                             for mint, body in capture["responses"].items())
        elif re.search(r"/source-audit/.*-[a-f0-9]{64}\.json$", path):
            digest = Path(path).stem.rsplit("-", 1)[1]
            if hashlib.sha256((ROOT / path).read_bytes()).hexdigest() != digest:
                raise ValueError("Capture filename does not match its SHA-256")
            responses.extend({**request, "asOf": request["receivedAt"]} for request in read(path)["requests"])

    ledger = {}
    for line in (ROOT / "validation/forward/ledger.csv").read_text().splitlines()[1:]:
        lock_id, *_, digest = line.split(",")
        if lock_id in ledger:
            raise ValueError(f"Duplicate forward ledger entry: {lock_id}")
        ledger[lock_id] = digest
    for lock_id, digest in ledger.items():
        lock_path = f"validation/forward/locks/{lock_id}.json"
        if lock_path not in paths or hashlib.sha256((ROOT / lock_path).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Forward ledger SHA-256 mismatch: {lock_id}")
    grades = [{"lock": read(f"validation/forward/locks/{grade['lock']}.json"), "grade": grade}
              for path in sorted(paths) if "/forward/grades/" in path for grade in [read(path)]]
    if not responses or not grades:
        raise ValueError("Audit requires both source captures and graded horizons")
    case_dir = ROOT / "validation/cases"
    case_paths = sorted(str(path.relative_to(ROOT)) for path in case_dir.glob("*.json"))
    if not case_paths or not set(case_paths) <= paths:
        raise ValueError("Every frozen case must be in the SHA-256 manifest")
    cases = [read(path) for path in case_paths]
    flows = [case for case in cases if case.get("flowBefore")] + flow_pairs
    if not flows:
        raise ValueError("Audit requires frozen liquidity pairs")
    adapter = subprocess.run(["node", "scripts/source-observed.ts"], input=json.dumps(
        {"responses": responses, "grades": grades, "flows": flows, "tradeSamples": trade_samples, "cases": cases, "caseReserves": case_reserves}), text=True, capture_output=True, cwd=ROOT, check=True)
    observed = json.loads(adapter.stdout)
    checks = Counter()
    unread = Counter()
    failures = []
    for source, actual in zip(responses, observed["pools"], strict=True):
        expected = expected_pool(source["mint"], source["body"], source["asOf"])
        mint = source["mint"]
        if expected is None or actual is None:
            raise ValueError(f"Missing control pool: {mint}")
        checks["POOL-01"] += 1
        if (expected["pool"], expected["reserve"]) != (actual["pool"], actual["reserve"]):
            failures.append(f"POOL-01 {mint}")
        checks["EXIT-01"] += 1
        target, output = expected["exit"], actual["exit"]
        shares_equal = (target["share"] == output["share"] or
                        (target["share"] is not None and output["share"] is not None and
                         math.isclose(target["share"], output["share"], rel_tol=1e-12)))
        if (target["level"], target["usd"]) != (output["level"], output["usd"]) or not shares_equal:
            failures.append(f"EXIT-01 {mint}")
        checks["POOL-03"] += 1
        if not sample_matches(expected["depth"], actual["depth"]):
            failures.append(f"POOL-03 {mint}: reserve breakdown or position ladder")
        target, output = expected["classification"], actual["classification"]
        checks["STATE-01"] += 1
        if target["score"] != output["score"]:
            failures.append(f"STATE-01 {mint}: score")
        for a, b in zip(target["signals"], output["signals"], strict=True):
            x, y = a["value"], b["value"]
            if (a["key"] != b["key"] or a["hit"] != b["hit"] or not
                    (x == y or (x is not None and y is not None and math.isclose(x, y, rel_tol=1e-12)))):
                failures.append(f"STATE-01 {mint}: {a['key']}")
        checks["STATE-02"] += 1
        if (target["state"], target["code"]) != (output["state"], output["code"]):
            failures.append(f"STATE-02 {mint}: first-read state or reason code")
        if expected["sides"] is None:
            unread["TRADE-01"] += 1
        else:
            checks["TRADE-01"] += 1
            if expected["sides"] != actual["sides"]:
                failures.append(f"TRADE-01 {mint}")

    for case, actual in zip(flows, observed["flows"], strict=True):
        expected = expected_flow(case)
        for key, fields in (("LIQ-01", ("window", "level", "change")), ("LIQ-02", ("price", "depth", "lp"))):
            checks[key] += 1
            for field in fields:
                a, b = expected[field], actual[field]
                if a == b or (isinstance(a, Decimal) and b is not None and math.isclose(a, b, abs_tol=1e-12)):
                    continue
                failures.append(f"{key} {case['id']} {field}: expected {a}, received {b}")

        if case["metrics"].get("volume") is not None:
            checks["LIQ-04"] += 1
            if expected_backing(case["metrics"], expected) != actual["backing"]:
                failures.append(f"LIQ-04 {case['id']}: estimated backing verdict")

    for index, (source, actual) in enumerate(zip(trade_samples, observed["tradeSamples"], strict=True)):
        expected = expected_trade_sample(source)
        if expected["window"] is None:
            unread["TRADE-02"] += 1
            continue
        checks["TRADE-02"] += 1
        if not sample_matches(expected, actual):
            failures.append(f"TRADE-02 recent sample {index}")

    case_replay = []
    for case, actual in zip(cases, observed["cases"], strict=True):
        exit_checks = expected_case_exit(case)
        outcomes = {}
        for field, expected in exit_checks.items():
            if field == "comparison" and expected is None and actual[field] is None:
                outcomes[field] = "unread"
                continue
            ok = sample_matches(expected, actual[field])
            outcomes[field] = "pass" if ok else "fail"
            if not ok:
                failures.append(f"EXIT-01 case {case['id']}: {field}")
        checks["EXIT-01"] += 1
        margins = expected_margins(case)
        if not margins and not actual["margins"]:
            unread["STATE-03"] += 1
            outcomes["margins"] = "unread"
        else:
            checks["STATE-03"] += 1
            ok = sample_matches(margins, actual["margins"])
            outcomes["margins"] = "pass" if ok else "fail"
            if not ok:
                failures.append(f"STATE-03 case {case['id']}: applicable rule margins")
        trade_expected = expected_sample((case.get("tradeSample") or {}).get("trades", []))
        if trade_expected["window"] is None and actual["sample"]["window"] is None:
            unread["TRADE-02"] += 1
            outcomes["tradeSample"] = "unread"
        else:
            checks["TRADE-02"] += 1
            ok = sample_matches(trade_expected, actual["sample"])
            outcomes["tradeSample"] = "pass" if ok else "fail"
            if not ok:
                failures.append(f"TRADE-02 case {case['id']}: sampled rankings")
        case_replay.append({"id": case["id"], "symbol": case["token"]["symbol"],
                            "asOf": case["snapshot"]["asOf"], **outcomes})
    case_panel = []
    for record, actual in zip(case_reserves, observed["caseReserves"], strict=True):
        now, before, holder = (decimal(record[field]) for field in ("now", "before", "position"))
        outcomes = {"id": record["id"], "lock": record["lock"], "horizon": record["horizon"]}
        if now is None:
            unread["EXIT-01"] += 1
            outcomes["status"] = "unread"
        else:
            reference_share, reference_level = exit_position(Decimal(1000), now)
            position = holder if holder is not None and holder > 0 else Decimal(1000)
            share, level = exit_position(position, now)
            prior_share, prior_level = exit_position(position, before)
            expected = {"reference": {"usd": Decimal(1000), "share": reference_share, "level": reference_level},
                        "comparison": {"before": {"reserveUsd": before, "share": prior_share, "level": prior_level},
                                       "now": {"reserveUsd": now, "share": share, "level": level}}
                                      if record["horizon"] and prior_share is not None and share is not None else None}
            checks["EXIT-01"] += 1
            ok = sample_matches(expected, actual)
            outcomes.update(status="pass" if ok else "fail", reserveUsd=float(now),
                            positionUsd=float(position), positionLevel=level, referenceLevel=reference_level,
                            priorPositionLevel=prior_level if prior_share is not None else None)
            if not ok:
                failures.append(f"EXIT-01 case panel {record['id']} h{record['horizon']}")
        case_panel.append(outcomes)
    forward_replay = []
    for pair, actual in zip(grades, observed["grades"], strict=True):
        grade = pair["grade"]
        expected = {row["state"]: row for row in expected_grade(pair["lock"], grade)}
        checks["VAL-01"] += 1
        if expected != {row["state"]: row for row in actual["rows"]}:
            failures.append(f"VAL-01 {grade['lock']} h{grade['horizon']}: counts")
        tests = {}
        control = expected["Alive"]
        for hypothesis, state in (("H1", "Zombie"), ("H2", "Declining")):
            tested = expected[state]
            sample = tested["read"] + control["read"]
            fades = tested["faded"] + control["faded"]
            n = tested["read"]
            # Exact integer combinations for the right hypergeometric tail.
            probability = None
            if n and control["read"]:
                terms = range(max(tested["faded"], n - (sample - fades)), min(n, fades) + 1)
                probability = sum(math.comb(fades, k) * math.comb(sample - fades, n - k)
                                  for k in terms) / math.comb(sample, n)
            tests[hypothesis] = {"p": probability, "supported": probability is not None and probability < .05}
        for result in actual["tests"]:
            test = tests[result["id"]]
            a, b = test["p"], result["p"]
            if test["supported"] != result["supported"] or not (
                    a == b or (a is not None and b is not None and math.isclose(a, b, abs_tol=1e-9))):
                failures.append(f"VAL-01 {grade['lock']} h{grade['horizon']}: {result['id']}")
        if set(tests) != {result["id"] for result in actual["tests"]}:
            failures.append(f"VAL-01 {grade['lock']} h{grade['horizon']}: hypothesis IDs")
        forward_replay.append({"lock": grade["lock"], "horizon": grade["horizon"], "tests": tests})
    print(json.dumps({"checks": checks, "unread": unread, "failures": failures,
                      "caseReplay": case_replay, "casePanel": case_panel, "forwardReplay": forward_replay, "controlForward": control_outcomes(paths), "panel": panel,
                      "coverage": {key: {"comparisons": checks[key], "initialScope": value}
                                   for key, value in coverage.items()}}, indent=2))
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(audit())
