import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

/// One weekday of an opening schedule. `day` 0 = Sunday .. 6 = Saturday.
class HoursDay {
  const HoursDay({
    required this.day,
    this.open24h = false,
    this.closed = false,
    this.ranges = const [],
  });

  final int day;
  final bool open24h;
  final bool closed;
  final List<HoursRange> ranges;
}

class HoursRange {
  const HoursRange(this.open, this.close);

  /// `HH:mm`.
  final String open;
  final String close;
}

class OpeningHours {
  const OpeningHours({required this.timezone, required this.days});
  final String timezone;
  final List<HoursDay> days;

  bool get hasAny => days.any((d) => d.open24h || (!d.closed && d.ranges.isNotEmpty));

  /// Builds the schedule from `hours[{dayOfWeek,open24h,closed,opensAt,closesAt,timeZone}]`.
  static OpeningHours? fromRows(Object? raw) {
    if (raw is! List || raw.isEmpty) return null;
    final byDay = <int, ({bool open24h, bool closed, List<HoursRange> ranges})>{};
    String zone = '';
    for (final r in raw.whereType<Map>()) {
      final day = (r['dayOfWeek'] as num?)?.toInt();
      if (day == null || day < 0 || day > 6) continue;
      final cur = byDay[day] ?? (open24h: false, closed: false, ranges: <HoursRange>[]);
      var open24h = cur.open24h;
      var closed = cur.closed;
      if (r['open24h'] == true) {
        open24h = true;
      } else if (r['closed'] == true) {
        closed = true;
      } else if (r['opensAt'] is String && r['closesAt'] is String) {
        cur.ranges.add(HoursRange(r['opensAt'] as String, r['closesAt'] as String));
      }
      byDay[day] = (open24h: open24h, closed: closed, ranges: cur.ranges);
      if (zone.isEmpty && r['timeZone'] is String) zone = r['timeZone'] as String;
    }
    if (byDay.isEmpty) return null;
    final days = [
      for (final e in byDay.entries.toList()..sort((a, b) => a.key.compareTo(b.key)))
        HoursDay(
          day: e.key,
          open24h: e.value.open24h,
          closed: e.value.closed,
          ranges: e.value.ranges,
        ),
    ];
    return OpeningHours(timezone: zone, days: days);
  }
}

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---------------------------------------------------------------- zones ----

bool _tzReady = false;
void _ensureTz() {
  if (_tzReady) return;
  tzdata.initializeTimeZones();
  _tzReady = true;
}

const _zoneAliases = <String, String>{
  'pkt': 'Asia/Karachi',
  'pakistan standard time': 'Asia/Karachi',
  'pakistan': 'Asia/Karachi',
  'karachi': 'Asia/Karachi',
  'lahore': 'Asia/Karachi',
  'islamabad': 'Asia/Karachi',
  'rawalpindi': 'Asia/Karachi',
  'faisalabad': 'Asia/Karachi',
  'wazirabad': 'Asia/Karachi',
  'asia/lahore': 'Asia/Karachi',
  'asia/islamabad': 'Asia/Karachi',
  'utc': 'UTC',
  'gmt': 'UTC',
  'z': 'UTC',
};

/// Any stored zone spelling to an IANA name; '' when it cannot be resolved.
String normalizeZone(String? zone) {
  final raw = (zone ?? '').trim();
  if (raw.isEmpty) return '';
  _ensureTz();
  final candidate = _zoneAliases[raw.toLowerCase()] ?? raw;
  try {
    return tz.getLocation(candidate).name;
  } catch (_) {
    // case-insensitive fallback
    final lower = candidate.toLowerCase();
    for (final name in tz.timeZoneDatabase.locations.keys) {
      if (name.toLowerCase() == lower) return tz.getLocation(name).name;
    }
    return '';
  }
}

/// Canonical form so link names (`Asia/Calcutta`) and their targets match.
String _canonical(String iana) {
  final loc = tz.getLocation(iana);
  // Compare by name first; equal rules are caught by the offset check.
  return loc.name;
}

Duration _zoneOffset(String iana, DateTime at) =>
    tz.TZDateTime.from(at.toUtc(), tz.getLocation(iana)).timeZoneOffset;

/// The device's current UTC offset at [at].
Duration deviceOffset(DateTime at) => at.toLocal().timeZoneOffset;

/// True only when the viewer's zone really differs from the business's:
/// names are compared canonically, then the actual UTC offsets now and in
/// January / July (two names with the same rules never show the note).
/// Unknown or empty zone: false.
bool viewerInOtherZone(
  String? timezone, {
  DateTime? at,
  String? viewerZone,
  Duration Function(DateTime at) viewerOffset = deviceOffset,
}) {
  final listing = normalizeZone(timezone);
  if (listing.isEmpty) return false;
  final now = (at ?? DateTime.now()).toUtc();
  if (viewerZone != null) {
    final viewer = normalizeZone(viewerZone);
    if (viewer.isNotEmpty && _canonical(viewer) == _canonical(listing)) {
      return false;
    }
  }
  final year = now.year;
  final instants = [now, DateTime.utc(year, 1, 1), DateTime.utc(year, 7, 1)];
  return instants.any((i) => viewerOffset(i) != _zoneOffset(listing, i));
}

// ---------------------------------------------------------------- status ----

int toMinutes(String hhmm) {
  final p = hhmm.split(':');
  return (int.tryParse(p[0]) ?? 0) * 60 + (p.length > 1 ? int.tryParse(p[1]) ?? 0 : 0);
}

/// `9:00 AM`.
String formatHoursTime(String hhmm) {
  final m = toMinutes(hhmm);
  final h = m ~/ 60;
  final mi = m % 60;
  final suffix = h >= 12 && h < 24 ? 'PM' : 'AM';
  final hour = h % 12 == 0 ? 12 : h % 12;
  return '$hour:${mi.toString().padLeft(2, '0')} $suffix';
}

({int day, int minutes}) _partsIn(String iana, DateTime at) {
  final t = tz.TZDateTime.from(at.toUtc(), tz.getLocation(iana));
  return (day: t.weekday % 7, minutes: t.hour * 60 + t.minute);
}

List<({int open, int close})> _intervals(List<HoursRange> ranges) => [
  for (final r in ranges)
    (
      open: toMinutes(r.open),
      close: toMinutes(r.close) <= toMinutes(r.open)
          ? toMinutes(r.close) + 1440
          : toMinutes(r.close),
    ),
];

HoursDay? _dayOf(OpeningHours h, int day) => h.days.where((d) => d.day == day).firstOrNull;

/// Open / Closed in the BUSINESS's zone, never the viewer's. A range whose
/// close is not after its open passes midnight.
bool isOpenNow(OpeningHours hours, DateTime at) {
  final zone = normalizeZone(hours.timezone);
  if (zone.isEmpty) return false;
  final (:day, :minutes) = _partsIn(zone, at);
  final today = _dayOf(hours, day);
  final yesterday = _dayOf(hours, (day + 6) % 7);
  if (today?.open24h ?? false) return true;
  if (yesterday != null &&
      !yesterday.closed &&
      _intervals(yesterday.ranges).any((r) => r.close > 1440 && minutes < r.close - 1440)) {
    return true;
  }
  if (today == null || today.closed) return false;
  return _intervals(today.ranges).any((r) => minutes >= r.open && minutes < r.close);
}

class HoursSummary {
  const HoursSummary(this.open, this.text);
  final bool open;
  final String text;
}

/// Status line: `Open now · 9:00 AM – 5:00 PM`, `Open 24 hours`, or a closed
/// text. Null when the zone is unknown (no status then). [cityName] adds
/// ` (City time)` when the viewer is in another zone.
HoursSummary? hoursSummary(
  OpeningHours hours, {
  DateTime? at,
  String? cityName,
  Duration Function(DateTime at) viewerOffset = deviceOffset,
}) {
  final zone = normalizeZone(hours.timezone);
  if (zone.isEmpty || !hours.hasAny) return null;
  final now = at ?? DateTime.now();
  final (:day, :minutes) = _partsIn(zone, now);
  final today = _dayOf(hours, day);
  final open = isOpenNow(hours, now);
  final other =
      cityName != null &&
      cityName.isNotEmpty &&
      viewerInOtherZone(hours.timezone, at: now, viewerOffset: viewerOffset);
  final suffix = other ? ' ($cityName time)' : '';
  if (today?.open24h ?? false) return HoursSummary(true, 'Open 24 hours$suffix');
  if (open) {
    final yesterday = _dayOf(hours, (day + 6) % 7);
    HoursRange? current;
    if (today != null && !today.closed) {
      for (final r in today.ranges) {
        final iv = _intervals([r]).first;
        if (minutes >= iv.open && minutes < iv.close) current = r;
      }
    }
    if (current == null && yesterday != null) {
      for (final r in yesterday.ranges) {
        final iv = _intervals([r]).first;
        if (iv.close > 1440 && minutes < iv.close - 1440) current = r;
      }
    }
    final range = current == null
        ? ''
        : ' · ${formatHoursTime(current.open)} – ${formatHoursTime(current.close)}';
    return HoursSummary(true, 'Open now$range$suffix');
  }
  for (var i = 0; i < 7; i++) {
    final d = _dayOf(hours, (day + i) % 7);
    if (d == null || d.closed || !(d.open24h || d.ranges.isNotEmpty)) continue;
    if (i == 0 && !d.open24h && d.ranges.every((r) => toMinutes(r.open) <= minutes)) {
      continue;
    }
    final when = i == 0 ? '' : (i == 1 ? ' tomorrow' : ' ${dayNames[d.day]}');
    final opens = d.open24h ? '12:00 AM' : formatHoursTime(d.ranges.first.open);
    return HoursSummary(false, 'Closed · Opens $opens$when$suffix');
  }
  return HoursSummary(false, 'Closed$suffix');
}
