"""Deterministic BaZi cards, separate from the model's prose."""
from datetime import date, datetime, time, timedelta, timezone
import re
from zoneinfo import ZoneInfo

from lunar_python import Solar


_TZ = {**dict.fromkeys(("台灣", "臺灣", "台湾", "taiwan", "tw"), "Asia/Taipei"),
       **dict.fromkeys(("中國大陸", "中国大陆", "中國", "中国", "china", "cn"), "Asia/Shanghai"),
       **dict.fromkeys(("香港", "hong kong", "hk"), "Asia/Hong_Kong"),
       **dict.fromkeys(("澳門", "澳门", "macau", "macao", "mo"), "Asia/Macau")}
_TERM_TZ = timezone(timedelta(hours=8))  # lunar-python's solar-term reference.
_STEM_ELEMENTS = dict(zip("甲乙丙丁戊己庚辛壬癸", "木木火火土土金金水水"))
_BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
_CHART = re.compile(
    r"算命|(?:排|看|讀|读|解|給|给|列|算|打開|打开).{0,8}(?:命[盤盘]|八字|四柱)|"
    r"(?:命[盤盘]|八字|四柱).{0,8}(?:怎[麼么]|如何|分析|解[讀读])|"
    r"\b(?:my birth chart|my bazi|bazi reading|four pillars reading)\b", re.I)
_NOT_CHART = re.compile(
    r"(?:合[盤盘]|紫微|塔[羅罗]|六爻|梅花易[數数])|"
    r"(?:先[別别]|不要|不用|不想|不需要|別|别|未必需要).{0,4}(?:算命|排[盤盘]|看命[盤盘]|算八字)|"
    r"^(?:[請请]問)?(?:算命|命[盤盘]|八字|四柱)(?:是|有)什[麼么]|"
    r"(?:what is (?:bazi|a birth chart)|don.t (?:read|calculate) my birth chart)", re.I)


def is_birth_chart_request(question: str) -> bool:
    value = question.strip()
    # A partner's chart must not silently be replaced with the current profile.
    third_person = re.search(r"(?:幫|帮|給|给).{0,2}(?:他|她|我媽|我妈|我爸|我朋友|我老婆|我先生|對方|对方).{0,4}(?:算|排|看)", value)
    return bool(value and not third_person and not _NOT_CHART.search(value)
                and (_CHART.search(value) or re.fullmatch(r"[請请]?(?:排[盤盘]|八字|四柱)[。！!]?", value)))


def _eight(dt: datetime):
    e = Solar.fromYmdHms(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second).getLunar().getEightChar()
    e.setSect(2)  # Civil midnight for the day pillar; lunar-python late-Zi hour convention.
    return e


def _valid_instants(local: datetime, tz):
    instants = set()
    for fold in (0, 1):
        candidate = local.replace(tzinfo=tz, fold=fold).astimezone(_TERM_TZ)
        if candidate.astimezone(tz).replace(tzinfo=None) == local:
            instants.add(candidate)
    return instants


def calculate_birth_chart(profile: dict) -> dict | None:
    """Calculate from the signed-in user's opt-in input, not from chat text.

    Use civil local time for day/hour. For year/month, compare the actual
    birth instant to solar terms in the library's UTC+8 reference. Never
    assume a time or that a multi-timezone country has one default timezone.
    """
    raw_date = str(profile.get("birth_date") or "")
    try:
        if not re.fullmatch(r"\d{4}-\d\d-\d\d", raw_date):
            return None
        born = date.fromisoformat(raw_date)
        if not 1900 <= born.year <= min(date.today().year, 2100) or born > date.today():
            return None
    except ValueError:
        return None

    no_time = profile.get("birth_time_unknown")
    branch = str(profile.get("birth_shichen") or "").strip()[:1]
    span_known = not no_time and bool(branch) and branch in _BRANCHES
    slot = str(profile.get("birth_time_slot") or "")
    known = not no_time and not span_known and bool(re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", slot))
    civil = _eight(datetime.combine(born, time(12)))
    if known:
        start = time.fromisoformat(slot)
        # An exact hour with no minute in an inline profile covers 60 minutes.
        ends = (start, time(start.hour, 59, 59)) if profile.get("birth_hour") is not None and profile.get("birth_minute") is None else (start,)
    elif span_known:
        index = _BRANCHES.index(branch)
        ends = (time.min, time(0, 59, 59), time(23), time(23, 59, 59)) if index == 0 else (
            time(index * 2 - 1), time(index * 2, 59, 59))
    else:
        ends = (time.min, time(23, 59, 59))
    y = m = h = None
    issues = []
    if span_known:
        issues.append("approximate_time")
    elif not known:
        issues.append("unknown_time")
    zone = _TZ.get(str(profile.get("country") or "").strip().casefold())
    if not zone:
        issues.append("unknown_zone")
    else:
        tz = ZoneInfo(zone)
        # Keep a pillar only when all plausible time endpoints agree.
        local_times = [datetime.combine(born, value) for value in ends]
        term_instants = set().union(*(_valid_instants(value, tz) for value in local_times))
        if term_instants:
            term_charts = [_eight(dt) for dt in term_instants]
            years = {e.getYear() for e in term_charts}
            months = {e.getMonth() for e in term_charts}
            y = next(iter(years)) if len(years) == 1 else None
            m = next(iter(months)) if len(months) == 1 else None
            if not y or not m:
                issues.append("solar_term_boundary")
        else:
            issues.append("invalid_local_time")
        if (known or span_known) and term_instants:
            hours = {_eight(value).getTime() for value in local_times}
            h = next(iter(hours)) if len(hours) == 1 else None
            if not h:
                issues.append("hour_boundary")
    return {"system": "bazi", "method": "local_civil_midnight_solar_terms",
            "pillars": {"year": y, "month": m, "day": civil.getDay(), "hour": h},
            "day_master": civil.getDayGan() + _STEM_ELEMENTS[civil.getDayGan()], "limitations": issues}


def chart_message(code: str, language: str | None) -> str:
    # Core UX strings; no dates, locations or user data included.
    messages = {
        "missing_date": ("可以，我先幫你排八字。請到個人設定補上國曆出生日期、出生地及時間；時辰不確定可選未知。",
                         "可以，我先帮你排八字。请到个人设置补上公历出生日期、出生地和时间；时辰不确定可选未知。",
                         "I can calculate your BaZi chart. Enter your Gregorian birth date, birthplace and birth time in your profile. You can mark the time as unknown."),
        "model_unavailable": ("命盤已排好；解讀這次沒完成，下面是已算出的四柱。",
                               "命盘已排好；解读这次没完成，下面是已算出的四柱。",
                               "The chart is calculated below. The written interpretation couldn't finish this time."),
    }
    lang = (language or "").lower()
    return messages[code][2 if lang.startswith("en") else 1 if lang.startswith("zh-hans") else 0]
