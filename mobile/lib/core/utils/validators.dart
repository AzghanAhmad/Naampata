import '../constants/limits.dart';

/// Form validators. Each returns an error message or `null` when valid.
/// Copy mirrors the web register/login forms.
abstract final class Validators {
  static final _email = RegExp(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$",
  );

  static const _commonPasswords = {
    'password',
    'password1',
    'password123',
    '12345678',
    '123456789',
    '1234567890',
    'qwertyui',
    'qwerty123',
    'iloveyou',
    'abc12345',
    '11111111',
    '00000000',
    'letmein1',
    'welcome1',
    'admin123',
    'passw0rd',
    '1q2w3e4r',
    'qwertyuiop',
    'monkey123',
    'dragon123',
  };

  static String? email(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty || v.length > AuthLimits.emailMax || !_email.hasMatch(v)) {
      return 'Enter a valid email';
    }
    return null;
  }

  /// Login: only presence (the server decides); max 64.
  static String? loginPassword(String? value) {
    final v = value ?? '';
    if (v.isEmpty) return 'Enter your password';
    if (v.length > AuthLimits.passwordMax) {
      return 'Use at most ${AuthLimits.passwordMax} characters';
    }
    return null;
  }

  /// New password rules: 8-64, not too common, not the email.
  static String? newPassword(String? value, {String? email}) {
    final v = value ?? '';
    if (v.length < AuthLimits.passwordMin) {
      return 'Use at least ${AuthLimits.passwordMin} characters';
    }
    if (v.length > AuthLimits.passwordMax) {
      return 'Use at most ${AuthLimits.passwordMax} characters';
    }
    if (_commonPasswords.contains(v.toLowerCase())) {
      return 'This password is too common';
    }
    if (email != null && email.trim().isNotEmpty && v.toLowerCase() == email.trim().toLowerCase()) {
      return "Your password can't be your email";
    }
    return null;
  }

  static String? confirmPassword(String? value, String original) =>
      value == original ? null : "The two passwords don't match.";

  static String? firstName(String? value) => _name(value, 'Enter your first name');
  static String? lastName(String? value) => _name(value, 'Enter your last name');

  static String? _name(String? value, String emptyMessage) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return emptyMessage;
    if (v.length > AuthLimits.nameMax) {
      return 'Use at most ${AuthLimits.nameMax} characters';
    }
    return null;
  }

  static String? code(String? value) {
    final v = value?.trim() ?? '';
    return RegExp(r'^[0-9]{6}$').hasMatch(v)
        ? null
        : 'Enter the ${AuthLimits.codeLength}-digit code';
  }

  /// Required text with a max length.
  static String? required(String? value, {required String message, int? max}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return message;
    if (max != null && v.length > max) return 'Use at most $max characters';
    return null;
  }
}
