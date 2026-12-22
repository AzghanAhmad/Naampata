import 'package:dio/dio.dart';

import '../errors/api_exception.dart';
import '../storage/token_store.dart';
import 'token_refresher.dart';

/// How a request treats the access token.
enum AuthMode {
  /// Public endpoint: never send a token.
  none,

  /// `Opt` endpoint: send the token when present; a bad token = guest.
  optional,

  /// `User` endpoint: token required, 401 -> refresh once -> retry once.
  required,
}

const String kAuthModeKey = 'authMode';
const String kRetriedKey = 'authRetried';

AuthMode authModeOf(RequestOptions o) {
  final v = o.extra[kAuthModeKey];
  return v is AuthMode ? v : AuthMode.required;
}

/// Implements contract 2.2: proactive refresh shortly before expiry, and on
/// 401 a single-flight refresh with ONE retry (flagged, so no loops).
class AuthInterceptor extends Interceptor {
  AuthInterceptor({required this._dio, required this._tokens, required this._refresher});

  final Dio _dio;
  final TokenStore _tokens;
  final TokenRefresher _refresher;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    final mode = authModeOf(options);
    if (mode == AuthMode.none) return handler.next(options);

    if (_tokens.hasRefreshToken && !_tokens.hasFreshAccessToken()) {
      try {
        await _refresher.refresh();
      } on ApiException catch (e) {
        if (mode == AuthMode.required) {
          return handler.reject(
            DioException(requestOptions: options, error: e, type: DioExceptionType.unknown),
            true,
          );
        }
        // Optional route: continue as a guest.
        return handler.next(options);
      }
    }
    final token = _tokens.accessToken;
    if (token != null) options.headers['Authorization'] = 'Bearer $token';
    handler.next(options);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final options = err.requestOptions;
    final is401 = err.response?.statusCode == 401;
    if (!is401 ||
        authModeOf(options) != AuthMode.required ||
        options.extra[kRetriedKey] == true ||
        !_tokens.hasRefreshToken) {
      return handler.next(err);
    }

    try {
      final sent = options.headers['Authorization'];
      final current = _tokens.accessToken;
      // Another request may have refreshed while this one was in flight.
      final token = (current != null && sent != 'Bearer $current')
          ? current
          : await _refresher.refresh();
      options.headers['Authorization'] = 'Bearer $token';
      options.extra[kRetriedKey] = true;
      final response = await _dio.fetch<dynamic>(options);
      handler.resolve(response);
    } on ApiException catch (e) {
      handler.reject(
        DioException(
          requestOptions: options,
          response: e.isSessionEnded ? err.response : null,
          error: e,
          type: DioExceptionType.unknown,
        ),
      );
    } on DioException catch (e) {
      handler.reject(e);
    }
  }
}
