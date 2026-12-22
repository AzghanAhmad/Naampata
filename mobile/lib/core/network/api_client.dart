import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../constants/limits.dart';
import '../errors/api_exception.dart';
import '../storage/token_store.dart';
import 'auth_interceptor.dart';
import 'paged.dart';
import 'redacting_logger.dart';
import 'token_refresher.dart';

export 'auth_interceptor.dart' show AuthMode;
export 'paged.dart';

/// The ONLY gateway to the backend. Repositories call this; screens never
/// touch Dio. Responses are envelope-unwrapped, errors are [ApiException].
class ApiClient {
  ApiClient({
    required this._dio,
    required TokenStore tokens,
    required TokenRefresher refresher,
    this._viewerKey,
    bool logRequests = false,
  }) {
    _dio.interceptors.add(AuthInterceptor(dio: _dio, tokens: tokens, refresher: refresher));
    if (logRequests && kDebugMode) {
      _dio.interceptors.add(RedactingLogInterceptor());
    }
  }

  final Dio _dio;
  final String Function()? _viewerKey;

  /// Base options shared by the main client and the bare refresh client.
  static Dio createDio(AppConfig config, {HttpClientAdapter? adapter}) {
    final dio = Dio(
      BaseOptions(
        baseUrl: config.apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 30),
        sendTimeout: const Duration(seconds: 30),
        contentType: Headers.jsonContentType,
        responseType: ResponseType.json,
        headers: {Headers.acceptHeader: Headers.jsonContentType, 'User-Agent': config.userAgent},
      ),
    );
    if (adapter != null) dio.httpClientAdapter = adapter;
    return dio;
  }

  /// Low-level request returning `data` + `meta`.
  Future<ApiResponse> send(
    String method,
    String path, {
    Map<String, dynamic>? query,
    Object? body,
    AuthMode auth = AuthMode.required,
    bool viewerKey = false,
    CancelToken? cancelToken,
  }) async {
    final headers = <String, dynamic>{};
    if (viewerKey && _viewerKey != null) {
      headers['x-viewer-key'] = _viewerKey();
    }
    try {
      final res = await _dio.request<dynamic>(
        path,
        data: body,
        queryParameters: _cleanQuery(query),
        cancelToken: cancelToken,
        options: Options(method: method, headers: headers, extra: {kAuthModeKey: auth}),
      );
      return unwrap(res.data);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  /// Unwraps `{success,data,meta}`; throws for `success:false`.
  static ApiResponse unwrap(Object? body) {
    if (body is Map && body.containsKey('success')) {
      if (body['success'] == false) {
        throw ApiException.fromEnvelope(
          (body['error'] is Map ? (body['error'] as Map)['statusCode'] as int? : null) ?? 500,
          body,
        );
      }
      final meta = body['meta'];
      return ApiResponse(body['data'], meta is Map ? Map<String, dynamic>.from(meta) : null);
    }
    return ApiResponse(body);
  }

  static Map<String, dynamic>? _cleanQuery(Map<String, dynamic>? q) {
    if (q == null) return null;
    final out = <String, dynamic>{};
    q.forEach((k, v) {
      if (v == null) return;
      if (v is String && v.isEmpty) return;
      if (v is Iterable && v.isEmpty) return;
      out[k] = v;
    });
    return out.isEmpty ? null : out;
  }

  /// GET returning `data` (Map, List or null).
  Future<Object?> get(
    String path, {
    Map<String, dynamic>? query,
    AuthMode auth = AuthMode.required,
    bool viewerKey = false,
    CancelToken? cancelToken,
  }) async => (await send(
    'GET',
    path,
    query: query,
    auth: auth,
    viewerKey: viewerKey,
    cancelToken: cancelToken,
  )).data;

  /// GET a `page/limit` endpoint. Pass `page`/`limit` inside [query].
  Future<Paged<T>> getPaged<T>(
    String path,
    T Function(Map<String, dynamic> json) fromJson, {
    Map<String, dynamic>? query,
    AuthMode auth = AuthMode.required,
    bool viewerKey = false,
    CancelToken? cancelToken,
  }) async {
    final res = await send(
      'GET',
      path,
      query: query,
      auth: auth,
      viewerKey: viewerKey,
      cancelToken: cancelToken,
    );
    return Paged<T>.fromResponse(res, fromJson);
  }

  Future<Object?> post(
    String path, {
    Object? body,
    Map<String, dynamic>? query,
    AuthMode auth = AuthMode.required,
    bool viewerKey = false,
    CancelToken? cancelToken,
  }) async => (await send(
    'POST',
    path,
    body: body,
    query: query,
    auth: auth,
    viewerKey: viewerKey,
    cancelToken: cancelToken,
  )).data;

  Future<Object?> patch(String path, {Object? body, AuthMode auth = AuthMode.required}) async =>
      (await send('PATCH', path, body: body, auth: auth)).data;

  Future<Object?> put(String path, {Object? body, AuthMode auth = AuthMode.required}) async =>
      (await send('PUT', path, body: body, auth: auth)).data;

  Future<Object?> delete(String path, {Object? body, AuthMode auth = AuthMode.required}) async =>
      (await send('DELETE', path, body: body, auth: auth)).data;

  /// `POST /uploads` (multipart, field `file`). [bytes] should already be
  /// compressed with `compressImageForUpload`. Returns the public URL.
  Future<String> uploadImage(
    Uint8List bytes, {
    String filename = 'photo.jpg',
    String mimeType = 'image/jpeg',
  }) async {
    if (bytes.length > FormLimits.uploadMaxBytes) {
      throw const ApiException(
        kind: ApiErrorKind.validation,
        code: 'FILE_TOO_LARGE',
        message: 'The image is larger than 5 MB.',
      );
    }
    final parts = mimeType.split('/');
    final form = FormData.fromMap({
      'file': MultipartFile.fromBytes(
        bytes,
        filename: filename,
        contentType: DioMediaType(parts.first, parts.last),
      ),
    });
    final data = await post('/uploads', body: form);
    final url = data is Map ? data['url'] : null;
    if (url is! String || url.isEmpty) throw ApiException.unknown;
    return url;
  }
}
