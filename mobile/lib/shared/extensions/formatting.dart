import 'package:intl/intl.dart';
import 'package:phone_numbers_parser/phone_numbers_parser.dart';

/// Formatting helpers that mirror the web (`lib/phone.ts`, `lib/format.ts`).

// ---------------------------------------------------------------- phone ----

/// NANP (+1, 10 digits) -> `+1 512-555-0101`; everything else in
/// international format (`+92 42 35550103`). A number without `+` is read
/// with [countryCode] (ISO alpha-2). Unreadable values are returned as-is.
String formatPhoneDisplay(String? raw, {String? countryCode}) {
  final input = raw?.trim() ?? '';
  if (input.isEmpty) return '';
  try {
    PhoneNumber phone;
    if (input.startsWith('+')) {
      phone = PhoneNumber.parse(input);
    } else {
      final iso = IsoCode.values
          .where((e) => e.name == (countryCode ?? '').toUpperCase())
          .firstOrNull;
      if (iso == null) return input;
      phone = PhoneNumber.parse(input, callerCountry: iso);
    }
    final nsn = phone.nsn;
    if (nsn.isEmpty) return input;
    if (phone.countryCode == '1' && nsn.length == 10) {
      return '+1 ${nsn.substring(0, 3)}-${nsn.substring(3, 6)}-${nsn.substring(6)}';
    }
    return '+${phone.countryCode} ${phone.format(format: PhoneNumberFormat.nsn)}';
  } catch (_) {
    return input;
  }
}

/// Value for `tel:` / `sms:`: no spaces, dashes or brackets; keeps a leading +.
String phoneForUri(String raw) {
  final trimmed = raw.trim();
  final digits = trimmed.replaceAll(RegExp(r'[^0-9]'), '');
  return trimmed.startsWith('+') ? '+$digits' : digits;
}

/// `https://wa.me/<digits>`.
String whatsAppUrl(String raw) => 'https://wa.me/${raw.replaceAll(RegExp(r'[^0-9]'), '')}';

// --------------------------------------------------------------- counts ----

/// Compact number: 999 -> `999`, 1200 -> `1.2K`, 2500000 -> `2.5M`.
String compactCount(int n) {
  if (n < 1000) return '$n';
  String trim(double v) {
    final s = v.toStringAsFixed(1);
    return s.endsWith('.0') ? s.substring(0, s.length - 2) : s;
  }

  if (n < 1000000) return '${trim(n / 1000)}K';
  return '${trim(n / 1000000)}M';
}

/// The word follows the REAL count: `countLabel('save', 1)` -> `1 save`,
/// `countLabel('save', 2)` -> `2 saves`, `countLabel('business', 2, plural:
/// 'businesses')`. Words ending in y (not vowel+y) become `ies`.
String countLabel(String word, int count, {String? plural}) {
  final w = count == 1 ? word : (plural ?? _pluralize(word));
  return '${compactCount(count)} $w';
}

String _pluralize(String word) {
  if (RegExp(r'[^aeiou]y$').hasMatch(word)) {
    return '${word.substring(0, word.length - 1)}ies';
  }
  if (RegExp(r'(s|x|z|ch|sh)$').hasMatch(word)) return '${word}es';
  return '${word}s';
}

// ----------------------------------------------------------------- time ----

final _dateFmt = DateFormat('d MMM y', 'en_GB');
final _dateTimeFmt = DateFormat('d MMM y, h:mm a', 'en_GB');

/// `5 Mar 2026`.
String formatDate(DateTime d) => _dateFmt.format(d.toLocal());

/// `5 Mar 2026, 3:05 pm`.
String formatDateTime(DateTime d) =>
    _dateTimeFmt.format(d.toLocal()).replaceAll('AM', 'am').replaceAll('PM', 'pm');

String _unit(int n, String one, String many) => n == 1 ? one : many;

/// Past: `just now`, `5 min ago`, `3 h ago`, `2 d ago` (<7 d), else the date.
/// Future: `in 10 min`, `in 4 hours`, `in 3 days`.
String relativeTime(DateTime when, {DateTime? now}) {
  final ref = now ?? DateTime.now();
  final diff = when.difference(ref);
  if (!diff.isNegative) {
    final mins = diff.inMinutes;
    if (mins < 1) return 'in a moment';
    if (mins < 60) return 'in $mins min';
    final hours = diff.inHours;
    if (hours < 48) return 'in $hours ${_unit(hours, 'hour', 'hours')}';
    final days = diff.inDays;
    return 'in $days days';
  }
  final past = diff.abs();
  if (past.inSeconds < 60) return 'just now';
  if (past.inMinutes < 60) return '${past.inMinutes} min ago';
  if (past.inHours < 24) return '${past.inHours} h ago';
  if (past.inDays < 7) return '${past.inDays} d ago';
  return formatDate(when);
}

/// Request expiry (web 5.8): >48 h `Expires in N days`; 1-48 h `Expires in N
/// hour(s)`; <1 h `Expires in N minute(s)` (min 1); past `Expired`.
String expiryText(DateTime expiresAt, {DateTime? now}) {
  final diff = expiresAt.difference(now ?? DateTime.now());
  if (diff.isNegative || diff == Duration.zero) return 'Expired';
  if (diff.inHours > 48) return 'Expires in ${diff.inDays} days';
  if (diff.inHours >= 1) {
    final h = diff.inHours;
    return 'Expires in $h ${_unit(h, 'hour', 'hours')}';
  }
  final m = diff.inMinutes < 1 ? 1 : diff.inMinutes;
  return 'Expires in $m ${_unit(m, 'minute', 'minutes')}';
}

// ---------------------------------------------------------- price/rating ----

/// BUDGET / MID_RANGE / PREMIUM / LUXURY -> display words.
String priceRangeLabel(String? value) => switch (value?.toUpperCase()) {
  'BUDGET' => 'Budget',
  'MID_RANGE' => 'Mid-range',
  'PREMIUM' => 'Premium',
  'LUXURY' => 'Luxury',
  null || '' => '',
  final other => other[0] + other.substring(1).toLowerCase().replaceAll('_', ' '),
};

/// `4.5 (12 reviews)`, `4.0 (1 review)`, or `No reviews yet`.
String ratingText(num? average, int? count) {
  final c = count ?? 0;
  if (c == 0 || average == null) return 'No reviews yet';
  return '${average.toStringAsFixed(1)} (${countLabel('review', c)})';
}
