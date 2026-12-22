import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

const _sensitive = {
  'authorization',
  'accesstoken',
  'refreshtoken',
  'password',
  'currentpassword',
  'newpassword',
  'token',
  'resettoken',
  'code',
  'credential',
  'identitytoken',
  'cookie',
  'set-cookie',
};

/// Returns a copy of [value] with secrets replaced by `***`.
Object? redact(Object? value) {
  if (value is Map) {
    return {
      for (final e in value.entries)
        e.key: _sensitive.contains('${e.key}'.toLowerCase()) ? '***' : redact(e.value),
    };
  }
  if (value is List) return value.map(redact).toList();
  return value;
}

/// Debug-only request log. Never prints bodies of auth calls, and redacts
/// headers and known secret fields everywhere.
class RedactingLogInterceptor extends Interceptor {
  RedactingLogInterceptor({void Function(String)? sink}) : sink = sink ?? ((m) => debugPrint(m));
  final void Function(String) sink;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    sink('--> ${options.method} ${options.uri} ${redact(options.headers)}');
    handler.next(options);
  }

  @override
  void onResponse(Response<dynamic> response, ResponseInterceptorHandler handler) {
    sink('<-- ${response.statusCode} ${response.requestOptions.uri}');
    handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    sink(
      '<-- ERR ${err.response?.statusCode ?? err.type.name} '
      '${err.requestOptions.uri}',
    );
    handler.next(err);
  }
}
