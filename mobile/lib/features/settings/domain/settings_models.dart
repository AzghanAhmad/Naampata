import '../../notifications/domain/notification_models.dart';

/// A signed-in device (`GET /users/me/sessions`).
class SessionInfo {
  const SessionInfo({
    required this.id,
    required this.current,
    this.userAgent,
    this.ipAddress,
    this.createdAt,
    this.lastUsedAt,
  });

  final String id;
  final bool current;
  final String? userAgent;
  final String? ipAddress;
  final DateTime? createdAt;
  final DateTime? lastUsedAt;

  String get device => describeUserAgent(userAgent);

  factory SessionInfo.fromJson(Map<String, dynamic> j) => SessionInfo(
    id: '${j['id']}',
    current: j['current'] == true,
    userAgent: j['userAgent'] as String?,
    ipAddress: j['ipAddress'] as String?,
    createdAt: _date(j['createdAt']),
    lastUsedAt: _date(j['lastUsedAt']),
  );
}

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

/// Readable device name from a User-Agent. The app sends
/// `NAAMPATAMobile/<version> (<platform>)`.
String describeUserAgent(String? ua) {
  final s = ua?.trim() ?? '';
  if (s.isEmpty) return 'Unknown device';
  final app = RegExp(r'^NAAMPATAMobile/[^ ]+ \(([^)]+)\)').firstMatch(s);
  if (app != null) return 'NAAMPATA app (${app.group(1)})';
  final os = s.contains('Android')
      ? 'Android'
      : (s.contains('iPhone') || s.contains('iPad'))
      ? 'iOS'
      : s.contains('Windows')
      ? 'Windows'
      : s.contains('Mac OS')
      ? 'Mac'
      : s.contains('Linux')
      ? 'Linux'
      : null;
  final browser = s.contains('Edg/')
      ? 'Edge'
      : s.contains('Firefox/')
      ? 'Firefox'
      : (s.contains('Chrome/') || s.contains('CriOS'))
      ? 'Chrome'
      : s.contains('Safari/')
      ? 'Safari'
      : null;
  if (browser != null && os != null) return '$browser on $os';
  return browser ?? os ?? 'Web browser';
}

/// One row of the account history (`GET /users/me/activity` -> `history.items`).
class ActivityEntry {
  const ActivityEntry({
    required this.id,
    required this.action,
    required this.by,
    this.reason,
    this.note,
    this.at,
  });

  final String id;
  final String action;
  final String by;
  final String? reason;
  final String? note;
  final DateTime? at;

  /// `PASSWORD_CHANGED` -> `Password changed`.
  String get title {
    final words = action.toLowerCase().replaceAll(RegExp(r'[_.]+'), ' ').trim();
    if (words.isEmpty) return 'Account change';
    return '${words[0].toUpperCase()}${words.substring(1)}';
  }

  factory ActivityEntry.fromJson(Map<String, dynamic> j) => ActivityEntry(
    id: '${j['id']}',
    action: (j['action'] as String?) ?? '',
    by: (j['by'] as String?) ?? 'You',
    reason: j['reason'] as String?,
    note: j['note'] as String?,
    at: _date(j['at']),
  );
}

/// One entry of `GET /users/me/notifications/preferences`.
class NotificationPreference {
  const NotificationPreference({required this.category, required this.inApp, required this.email});

  final NotificationCategory category;
  final bool inApp;
  final bool email;

  /// ACCOUNT and SECURITY messages can't be turned off (the API refuses).
  bool get locked =>
      category == NotificationCategory.account || category == NotificationCategory.security;

  NotificationPreference copyWith({bool? inApp, bool? email}) => NotificationPreference(
    category: category,
    inApp: inApp ?? this.inApp,
    email: email ?? this.email,
  );

  factory NotificationPreference.fromJson(Map<String, dynamic> j) => NotificationPreference(
    category: NotificationCategory.fromApi(j['category'] as String?),
    inApp: j['inApp'] != false,
    email: j['email'] != false,
  );
}

/// `POST /users/me/export/email` result.
class ExportRequested {
  const ExportRequested({required this.sent, this.nextAvailableAt});
  final bool sent;
  final DateTime? nextAvailableAt;

  factory ExportRequested.fromJson(Map<String, dynamic> j) =>
      ExportRequested(sent: j['sent'] != false, nextAvailableAt: _date(j['nextAvailableAt']));
}

/// `DELETE /users/me` result.
class DeletionScheduled {
  const DeletionScheduled({required this.message, this.recoverUntil});
  final String message;
  final DateTime? recoverUntil;

  factory DeletionScheduled.fromJson(Map<String, dynamic> j) => DeletionScheduled(
    message: (j['message'] as String?) ?? 'Your account is scheduled for deletion.',
    recoverUntil: _date(j['recoverUntil']),
  );
}
