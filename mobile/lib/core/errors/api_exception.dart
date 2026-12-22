import 'dart:io' show SocketException;

import 'package:dio/dio.dart';

enum ApiErrorKind {
  network,
  timeout,
  validation,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  rateLimited,
  server,
  cancelled,
  unknown,
}

/// Typed error for every failed API call. `message` is always safe to show to
/// the user (never a stack trace or a raw status line).
class ApiException implements Exception {
  const ApiException({
    required this.kind,
    required this.message,
    this.statusCode,
    this.code = 'UNKNOWN',
    this.details = const [],
    this.fieldErrors = const {},
  });

  final ApiErrorKind kind;
  final int? statusCode;

  /// Server error code (`BAD_REQUEST`, `NAME_CHANGE_LIMIT`, ...) or a local one
  /// (`NETWORK`, `TIMEOUT`, `SESSION_ENDED`).
  final String code;
  final String message;

  /// Raw validation sentences (`"firstName should not be empty"`).
  final List<String> details;

  /// field name -> friendly sentence, built from [details].
  final Map<String, String> fieldErrors;

  static const String sessionEndedCode = 'SESSION_ENDED';

  bool get isNetwork => kind == ApiErrorKind.network;
  bool get isTimeout => kind == ApiErrorKind.timeout;

  /// No answer from the server (offline, DNS, timeout): safe to retry, and
  /// must never sign the user out.
  bool get isConnectivity => isNetwork || isTimeout;
  bool get isUnauthorized => kind == ApiErrorKind.unauthorized;
  bool get isSessionEnded => code == sessionEndedCode;
  bool get isValidation => kind == ApiErrorKind.validation;

  String? fieldError(String field) => fieldErrors[field];

  static const ApiException noNetwork = ApiException(
    kind: ApiErrorKind.network,
    code: 'NETWORK',
    message: 'No internet connection. Check your connection and try again.',
  );

  static const ApiException timedOut = ApiException(
    kind: ApiErrorKind.timeout,
    code: 'TIMEOUT',
    message: 'This is taking too long. Check your connection and try again.',
  );

  static const ApiException cancelled = ApiException(
    kind: ApiErrorKind.cancelled,
    code: 'CANCELLED',
    message: 'The request was cancelled.',
  );

  static const ApiException sessionEnded = ApiException(
    kind: ApiErrorKind.unauthorized,
    statusCode: 401,
    code: sessionEndedCode,
    message: 'Your session has ended. Sign in again.',
  );

  static const ApiException unknown = ApiException(
    kind: ApiErrorKind.unknown,
    message: 'Something went wrong. Try again in a moment.',
  );

  /// Maps a Dio failure.
  factory ApiException.fromDio(DioException e) {
    final inner = e.error;
    if (inner is ApiException) return inner;
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.transformTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return timedOut;
      case DioExceptionType.cancel:
        return cancelled;
      case DioExceptionType.connectionError:
        return noNetwork;
      case DioExceptionType.badCertificate:
        return const ApiException(
          kind: ApiErrorKind.network,
          code: 'BAD_CERTIFICATE',
          message: 'We could not make a secure connection. Try again later.',
        );
      case DioExceptionType.badResponse:
        return ApiException.fromEnvelope(e.response?.statusCode ?? 0, e.response?.data);
      case DioExceptionType.unknown:
        if (inner is SocketException) return noNetwork;
        final status = e.response?.statusCode;
        if (status != null) {
          return ApiException.fromEnvelope(status, e.response?.data);
        }
        return unknown;
    }
  }

  /// Maps `{success:false,error:{statusCode,code,message,details}}`.
  factory ApiException.fromEnvelope(int status, Object? body) {
    String? serverMessage;
    var code = '';
    var details = <String>[];
    var effectiveStatus = status;
    if (body is Map) {
      final err = body['error'];
      if (err is Map) {
        final s = err['statusCode'];
        if (s is int && status == 0) effectiveStatus = s;
        if (err['code'] is String) code = err['code'] as String;
        if (err['message'] is String) serverMessage = err['message'] as String;
        details = _parseDetails(err['details']);
        if (serverMessage == null && err['message'] is List) {
          details = (err['message'] as List).map((e) => '$e').toList();
        }
      }
    }
    final kind = _kindFor(effectiveStatus);
    final fields = <String, String>{};
    for (final d in details) {
      final entry = _fieldFromDetail(d);
      if (entry != null) fields.putIfAbsent(entry.key, () => entry.value);
    }
    return ApiException(
      kind: kind,
      statusCode: effectiveStatus == 0 ? null : effectiveStatus,
      code: code.isEmpty ? _defaultCode(kind) : code,
      message: _friendlyMessage(kind, code, serverMessage, details),
      details: details,
      fieldErrors: fields,
    );
  }

  static ApiErrorKind _kindFor(int status) {
    if (status == 400 || status == 422) return ApiErrorKind.validation;
    if (status == 401) return ApiErrorKind.unauthorized;
    if (status == 403) return ApiErrorKind.forbidden;
    if (status == 404) return ApiErrorKind.notFound;
    if (status == 409) return ApiErrorKind.conflict;
    if (status == 429) return ApiErrorKind.rateLimited;
    if (status >= 500) return ApiErrorKind.server;
    return ApiErrorKind.unknown;
  }

  static String _defaultCode(ApiErrorKind kind) => switch (kind) {
    ApiErrorKind.validation => 'BAD_REQUEST',
    ApiErrorKind.unauthorized => 'UNAUTHORIZED',
    ApiErrorKind.forbidden => 'FORBIDDEN',
    ApiErrorKind.notFound => 'NOT_FOUND',
    ApiErrorKind.conflict => 'CONFLICT',
    ApiErrorKind.rateLimited => 'TOO_MANY_REQUESTS',
    ApiErrorKind.server => 'INTERNAL_ERROR',
    _ => 'UNKNOWN',
  };

  static const _genericServerTexts = {
    'bad request',
    'unauthorized',
    'forbidden',
    'not found',
    'conflict',
    'too many requests',
    'internal server error',
    'validation failed',
    'service unavailable',
    'bad gateway',
    'gateway timeout',
  };

  static String _friendlyMessage(
    ApiErrorKind kind,
    String code,
    String? serverMessage,
    List<String> details,
  ) {
    final text = serverMessage?.trim();
    final generic =
        text == null || text.isEmpty || _genericServerTexts.contains(text.toLowerCase());
    switch (kind) {
      case ApiErrorKind.validation:
        if (!generic) return text;
        return details.isNotEmpty
            ? 'Please check the highlighted fields and try again.'
            : 'We could not accept that. Please check what you entered.';
      case ApiErrorKind.unauthorized:
        return generic ? 'Your session has ended. Sign in again.' : text;
      case ApiErrorKind.forbidden:
        return generic ? 'You do not have permission to do that.' : text;
      case ApiErrorKind.notFound:
        return generic ? "We couldn't find that. It may have been removed." : text;
      case ApiErrorKind.conflict:
        return generic ? 'That conflicts with something that already exists.' : text;
      case ApiErrorKind.rateLimited:
        // Service-specific limits (NAME_CHANGE_LIMIT ...) carry their own copy.
        return (generic || code == 'TOO_MANY_REQUESTS')
            ? 'Too many attempts. Please wait a moment and try again.'
            : text;
      case ApiErrorKind.server:
        return 'Something went wrong. Try again in a moment.';
      default:
        return generic ? 'Something went wrong. Try again in a moment.' : text;
    }
  }

  static List<String> _parseDetails(Object? raw) {
    if (raw is List) {
      return raw
          .map((e) {
            if (e is String) return e;
            if (e is Map && e['field'] != null && e['message'] != null) {
              return '${e['field']} ${e['message']}';
            }
            return null;
          })
          .whereType<String>()
          .toList();
    }
    if (raw is String && raw.isNotEmpty) return [raw];
    return const [];
  }

  /// `"firstName should not be empty"` -> `firstName: "First name should not be empty"`.
  static MapEntry<String, String>? _fieldFromDetail(String detail) {
    final trimmed = detail.trim();
    final space = trimmed.indexOf(' ');
    if (space <= 0) return null;
    final field = trimmed.substring(0, space);
    if (!RegExp(r'^[A-Za-z_][A-Za-z0-9_.\[\]]*$').hasMatch(field)) return null;
    final rest = trimmed.substring(space + 1);
    return MapEntry(field, '${humanizeField(field)} $rest');
  }

  /// `firstName` -> `First name`.
  static String humanizeField(String field) {
    final spaced = field
        .replaceAllMapped(RegExp(r'([a-z0-9])([A-Z])'), (m) => '${m[1]} ${m[2]}')
        .replaceAll('_', ' ')
        .toLowerCase();
    return spaced.isEmpty ? spaced : '${spaced[0].toUpperCase()}${spaced.substring(1)}';
  }

  @override
  String toString() => 'ApiException($statusCode $code: $message)';
}

/// Message to show for any thrown object. Never leaks internals.
String friendlyError(Object? error) {
  if (error is ApiException) return error.message;
  if (error is DioException) return ApiException.fromDio(error).message;
  return ApiException.unknown.message;
}
