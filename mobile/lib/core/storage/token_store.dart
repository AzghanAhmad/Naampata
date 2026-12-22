import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Minimal key/value contract so tests can use an in-memory fake.
abstract interface class SecureKeyValueStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
}

/// Production implementation on Keychain (iOS, first_unlock) and the Android
/// Keystore-backed cipher storage of flutter_secure_storage 11.
class FlutterSecureKeyValueStore implements SecureKeyValueStore {
  FlutterSecureKeyValueStore([FlutterSecureStorage? storage])
    : _storage =
          storage ??
          const FlutterSecureStorage(
            aOptions: AndroidOptions(resetOnError: true),
            iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
          );

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String value) => _storage.write(key: key, value: value);

  @override
  Future<void> delete(String key) => _storage.delete(key: key);
}

/// Holds the session secrets.
///
/// * refresh token: persisted in secure storage (and mirrored in memory)
/// * access token + expiry: MEMORY ONLY, never written to disk
class TokenStore {
  TokenStore(this._secure, {DateTime Function()? clock}) : _now = clock ?? DateTime.now;

  static const String refreshKey = 'naampata.refresh_token';

  final SecureKeyValueStore _secure;
  final DateTime Function() _now;

  String? _refreshToken;
  String? _accessToken;
  DateTime? _accessExpiry;
  bool _loaded = false;

  /// Loads the persisted refresh token. Call once on launch.
  Future<void> init() async {
    if (_loaded) return;
    try {
      _refreshToken = await _secure.read(refreshKey);
    } catch (_) {
      // Corrupt keystore (e.g. after restore from backup): start signed out.
      _refreshToken = null;
      try {
        await _secure.delete(refreshKey);
      } catch (_) {}
    }
    _loaded = true;
  }

  String? get refreshToken => _refreshToken;
  bool get hasRefreshToken => _refreshToken != null && _refreshToken!.isNotEmpty;
  String? get accessToken => _accessToken;

  /// True when an access token exists and does not expire within [skew].
  bool hasFreshAccessToken({Duration skew = const Duration(seconds: 20)}) {
    final token = _accessToken;
    final expiry = _accessExpiry;
    if (token == null || expiry == null) return false;
    return _now().add(skew).isBefore(expiry);
  }

  /// Persists the refresh token FIRST, then publishes the access token.
  Future<void> saveSession({
    required String accessToken,
    required String refreshToken,
    required int expiresInSeconds,
  }) async {
    await _secure.write(refreshKey, refreshToken);
    _refreshToken = refreshToken;
    _accessToken = accessToken;
    _accessExpiry = _now().add(Duration(seconds: expiresInSeconds));
    _loaded = true;
  }

  Future<void> clear() async {
    _accessToken = null;
    _accessExpiry = null;
    _refreshToken = null;
    try {
      await _secure.delete(refreshKey);
    } catch (_) {}
  }
}
