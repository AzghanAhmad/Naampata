/// Auth limits mirrored from the web `constants/auth.ts` (`AL`).
/// The server stays authoritative; these only drive validation copy/timers.
abstract final class AuthLimits {
  static const int emailMax = 254;
  static const int nameMax = 50;
  static const int passwordMin = 8;
  static const int passwordMax = 64;
  static const int codeLength = 6;
  static const int codeMaxTries = 5;
  static const Duration resendCooldown = Duration(seconds: 60);
  static const int resendsBeforeSpamHint = 3;
}

/// Other form limits from the web `constants/limits.ts`.
abstract final class FormLimits {
  static const int reviewBodyMax = 2000;
  static const int reviewPhotosMax = 5;
  static const int searchQueryMax = 100;
  static const int supportSubjectMax = 120;
  static const int supportMessageMax = 2000;
  static const int chatMessageMax = 1000; // API limit (web says 2000)
  static const int uploadMaxBytes = 5 * 1024 * 1024;
}

/// Request header / pagination defaults.
abstract final class PageDefaults {
  static const int limit = 20;
}
