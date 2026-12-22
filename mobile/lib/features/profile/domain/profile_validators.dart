/// Validators for the edit-profile form (limits from contract 3.1).
abstract final class ProfileValidators {
  static const nameMax = 60;
  static const bioMax = 500;
  static const timeZoneMax = 60;

  static final _phone = RegExp(r'^\+?[0-9 ()-]{6,20}$');
  static final _timeZone = RegExp(r'^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+)*$');

  static String? firstName(String? v) => _name(v, 'Enter your first name');
  static String? lastName(String? v) => _name(v, 'Enter your last name');

  static String? _name(String? v, String empty) {
    final t = v?.trim() ?? '';
    if (t.isEmpty) return empty;
    if (t.length > nameMax) return 'Use at most $nameMax characters';
    return null;
  }

  /// Optional. Same pattern as the API: `^\+?[0-9 ()-]{6,20}$`.
  static String? phone(String? v) {
    final t = v?.trim() ?? '';
    if (t.isEmpty) return null;
    return _phone.hasMatch(t)
        ? null
        : 'Use 6 to 20 digits. You can add +, spaces, brackets and dashes.';
  }

  static String? bio(String? v) {
    if ((v?.length ?? 0) > bioMax) return 'Use at most $bioMax characters';
    return null;
  }

  /// Optional IANA zone such as `Asia/Karachi`.
  static String? timeZone(String? v) {
    final t = v?.trim() ?? '';
    if (t.isEmpty) return null;
    if (t.length > timeZoneMax || !_timeZone.hasMatch(t)) {
      return 'Use a zone like Asia/Karachi';
    }
    return null;
  }
}
