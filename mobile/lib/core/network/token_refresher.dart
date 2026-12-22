import 'dart:async';

import 'package:dio/dio.dart';

import '../errors/api_exception.dart';
import '../storage/token_store.dart';

/// Serialised refresh-token rotation.
///
/// Refresh tokens are single-use and rotating; re-using one revokes the whole
/// session family. So there is exactly ONE in-flight refresh and everybody
/// awaits the same future. The new refresh token is persisted BEFORE the
/// returned future completes (callers retry only after that).
class TokenRefresher {
  TokenRefresher({required this._dio, required this._tokens});

  /// A bare Dio (no auth interceptor) so refreshing can never recurse.
  final Dio _dio;
  final TokenStore _tokens;

  Future<String>? _inFlight;
  final _signedOut = StreamController<void>.broadcast();

  /// Emits when the session was ended by the server (refresh refused with
  /// 401/403). The AuthController listens and drops to guest.
  Stream<void> get onSignedOut => _signedOut.stream;

  bool get isRefreshing => _inFlight != null;

  /// Returns a fresh access token. Throws [ApiException.sessionEnded] when
  /// the server rejects the refresh token (storage already wiped), or a
  /// connectivity/server [ApiException] (session kept) otherwise.
  Future<String> refresh() {
    final running = _inFlight;
    if (running != null) return running;
    final future = _doRefresh().whenComplete(() => _inFlight = null);
    _inFlight = future;
    return future;
  }

  Future<String> _doRefresh() async {
    final refreshToken = _tokens.refreshToken;
    if (refreshToken == null || refreshToken.isEmpty) {
      throw ApiException.sessionEnded;
    }
    Response<dynamic> res;
    try {
      res = await _dio.post<dynamic>('/auth/refresh', data: {'refreshToken': refreshToken});
    } on DioException catch (e) {
      final ex = ApiException.fromDio(e);
      if (ex.statusCode == 401 || ex.statusCode == 403) {
        await endSession();
        throw ApiException.sessionEnded;
      }
      throw ex;
    }
    final body = res.data;
    final data = body is Map ? body['data'] : null;
    if (data is! Map || data['accessToken'] is! String || data['refreshToken'] is! String) {
      throw ApiException.unknown;
    }
    final expires = data['expiresIn'];
    await _tokens.saveSession(
      accessToken: data['accessToken'] as String,
      refreshToken: data['refreshToken'] as String,
      expiresInSeconds: expires is num ? expires.toInt() : 900,
    );
    return data['accessToken'] as String;
  }

  /// Wipes the session and tells the app it is signed out.
  Future<void> endSession() async {
    await _tokens.clear();
    if (!_signedOut.isClosed) _signedOut.add(null);
  }

  void dispose() => _signedOut.close();
}
