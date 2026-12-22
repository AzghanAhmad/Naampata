import '../../../core/errors/api_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/token_refresher.dart';
import '../../../core/storage/token_store.dart';
import '../domain/auth_models.dart';

/// All `/auth/*` calls plus `GET /users/me`. Tokens are stored here; the
/// controller only deals with users and states.
class AuthRepository {
  AuthRepository({required this._api, required this._tokens, required this._refresher});

  final ApiClient _api;
  final TokenStore _tokens;
  final TokenRefresher _refresher;

  /// Emits when the server ended the session (refresh refused).
  Stream<void> get onSessionEnded => _refresher.onSignedOut;

  Map<String, dynamic> _map(Object? data) =>
      data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{};

  // ------------------------------------------------------------ restore --

  /// Contract 2.4: no refresh token -> guest; else refresh -> persist ->
  /// `GET /users/me`. 401/403 wipes; network trouble keeps the session.
  Future<RestoreResult> restoreSession() async {
    await _tokens.init();
    if (!_tokens.hasRefreshToken) return const RestoredGuest();
    try {
      await _refresher.refresh();
    } on ApiException catch (e) {
      if (e.isSessionEnded) return const RestoredGuest();
      return RestoredOffline(e);
    }
    try {
      return RestoredUser(await me());
    } on ApiException catch (e) {
      if (e.statusCode == 401 || e.statusCode == 403) {
        await _refresher.endSession();
        return const RestoredGuest();
      }
      return RestoredOffline(e);
    }
  }

  // ----------------------------------------------------------- sign up --

  Future<CodeChallenge> register({
    required String email,
    required String password,
    required String firstName,
    required String lastName,
    required bool marketingOptIn,
    String? regionHint,
  }) async {
    final data = await _api.post(
      '/auth/register',
      auth: AuthMode.none,
      body: {
        'email': email.trim().toLowerCase(),
        'password': password,
        'firstName': firstName.trim(),
        'lastName': lastName.trim(),
        'marketingOptIn': marketingOptIn,
        if (regionHint != null && regionHint.isNotEmpty) 'regionHint': regionHint,
      },
    );
    return CodeChallenge.fromJson(_map(data));
  }

  /// Signs in with the emailed code (after register).
  Future<AppUser> verifyCode({required String challengeId, required String code}) async {
    final data = await _api.post(
      '/auth/verify-code',
      auth: AuthMode.none,
      body: {'challengeId': challengeId, 'code': code},
    );
    return _completeSignIn(data);
  }

  Future<CodeChallenge> resendCode(String challengeId) async {
    final data = await _api.post(
      '/auth/resend-code',
      auth: AuthMode.none,
      body: {'challengeId': challengeId},
    );
    return CodeChallenge.fromJson(_map(data));
  }

  // ----------------------------------------------------------- sign in --

  Future<AppUser> login({required String email, required String password}) async {
    final data = await _api.post(
      '/auth/login',
      auth: AuthMode.none,
      body: {'email': email.trim().toLowerCase(), 'password': password},
    );
    return _completeSignIn(data);
  }

  /// Stores the token pair first (so `/users/me` is authenticated), then
  /// loads the full account like the web does.
  Future<AppUser> _completeSignIn(Object? data) async {
    final m = _map(data);
    final access = m['accessToken'];
    final refresh = m['refreshToken'];
    if (access is! String || refresh is! String) throw ApiException.unknown;
    await _tokens.saveSession(
      accessToken: access,
      refreshToken: refresh,
      expiresInSeconds: (m['expiresIn'] as num?)?.toInt() ?? 900,
    );
    try {
      return await me();
    } catch (_) {
      await _tokens.clear();
      rethrow;
    }
  }

  /// Rotates the tokens (single-flight, persisted). Returns the access token.
  Future<String> refresh() => _refresher.refresh();

  Future<AppUser> me() async {
    final data = await _api.get('/users/me');
    return AppUser.fromJson(_map(data));
  }

  // ---------------------------------------------------------- sign out --

  /// Best effort server logout, then always wipe local state.
  Future<void> logout() async {
    try {
      if (_tokens.hasRefreshToken) await _api.post('/auth/logout');
    } on ApiException {
      // Offline or already ended: local wipe below is what matters.
    } finally {
      await _tokens.clear();
    }
  }

  Future<void> logoutAll() async {
    await _api.post('/auth/logout-all');
    await _tokens.clear();
  }

  /// Wipes local session only (forced end).
  Future<void> clearLocalSession() => _tokens.clear();

  // ---------------------------------------------------------- password --

  Future<CodeChallenge> forgotPassword(String email) async {
    final data = await _api.post(
      '/auth/forgot-password',
      auth: AuthMode.none,
      body: {'email': email.trim().toLowerCase()},
    );
    return CodeChallenge.fromJson(_map(data));
  }

  /// Returns the one-time reset token.
  Future<String> verifyResetCode({required String challengeId, required String code}) async {
    final data = await _api.post(
      '/auth/verify-reset-code',
      auth: AuthMode.none,
      body: {'challengeId': challengeId, 'code': code},
    );
    final token = _map(data)['resetToken'];
    if (token is! String) throw ApiException.unknown;
    return token;
  }

  Future<void> resetPassword({required String token, required String newPassword}) async {
    await _api.post(
      '/auth/reset-password',
      auth: AuthMode.none,
      body: {'token': token, 'newPassword': newPassword},
    );
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    await _api.post(
      '/auth/change-password',
      body: {'currentPassword': currentPassword, 'newPassword': newPassword},
    );
  }

  Future<void> resendVerification(String email) async {
    await _api.post(
      '/auth/resend-verification',
      auth: AuthMode.none,
      body: {'email': email.trim().toLowerCase()},
    );
  }
}
