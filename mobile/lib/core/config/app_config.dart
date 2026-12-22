import 'package:flutter/foundation.dart';

/// Deployment environment, chosen with `--dart-define=APP_ENV=dev|staging|prod`.
enum AppEnv { dev, staging, prod }

/// Compile-time configuration.
///
/// Values come from `--dart-define` / `--dart-define-from-file=config/<env>.json`:
///
/// * `APP_ENV`      dev (default) | staging | prod
/// * `API_BASE_URL` host only, WITHOUT `/api/v1` (the client appends it)
/// * `SITE_URL`     public website, default https://naampata.com
/// * `APP_VERSION`  shown in the User-Agent, default 1.0.0
///
/// The Google Maps key is NOT read here: it is injected only into the native
/// manifests (see README, "Google Maps").
///
/// This file is the ONLY place that may contain default hosts. Business logic
/// must always read [AppConfig].
class AppConfig {
  const AppConfig({
    required this.env,
    required this.apiHost,
    required this.siteUrl,
    required this.appVersion,
    required this.platformName,
  });

  /// Documented development defaults (used only when `API_BASE_URL` is empty
  /// and `APP_ENV=dev`): Android emulator reaches the host machine at
  /// 10.0.2.2, the iOS simulator at localhost. Backend dev port is 3000.
  static const String devAndroidHost = 'http://10.0.2.2:3000';
  static const String devIosHost = 'http://localhost:3000';

  static const String _envRaw = String.fromEnvironment('APP_ENV', defaultValue: 'dev');
  static const String _apiRaw = String.fromEnvironment('API_BASE_URL');
  static const String _siteRaw = String.fromEnvironment(
    'SITE_URL',
    defaultValue: 'https://naampata.com',
  );
  static const String _versionRaw = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');

  final AppEnv env;

  /// Host without `/api/v1` and without trailing slash.
  final String apiHost;
  final String siteUrl;
  final String appVersion;
  final String platformName;

  /// Reads the `--dart-define` values.
  factory AppConfig.fromEnvironment() => AppConfig.resolve(
    envName: _envRaw,
    apiHost: _apiRaw,
    siteUrl: _siteRaw,
    appVersion: _versionRaw,
    platform: defaultTargetPlatform,
  );

  /// Pure resolver (unit-testable).
  factory AppConfig.resolve({
    required String envName,
    required String apiHost,
    required String siteUrl,
    required String appVersion,
    required TargetPlatform platform,
  }) {
    final env = AppEnv.values.firstWhere(
      (e) => e.name == envName.toLowerCase(),
      orElse: () => AppEnv.dev,
    );
    var host = apiHost.trim();
    if (host.isEmpty) {
      host = platform == TargetPlatform.android ? devAndroidHost : devIosHost;
    }
    host = _stripApiSuffix(host);
    return AppConfig(
      env: env,
      apiHost: host,
      siteUrl: siteUrl.trim().replaceAll(RegExp(r'/+$'), ''),
      appVersion: appVersion,
      platformName: platform == TargetPlatform.iOS ? 'iOS' : 'Android',
    );
  }

  static String _stripApiSuffix(String host) {
    var h = host.replaceAll(RegExp(r'/+$'), '');
    if (h.endsWith('/api/v1')) h = h.substring(0, h.length - '/api/v1'.length);
    return h;
  }

  /// `<host>/api/v1`
  String get apiBaseUrl => '$apiHost/api/v1';

  String get userAgent => 'NAAMPATAMobile/$appVersion ($platformName)';

  bool get isProd => env == AppEnv.prod;
}
