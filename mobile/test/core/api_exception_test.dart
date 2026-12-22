import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';

DioException badResponse(int status, Object? body) => DioException(
  requestOptions: RequestOptions(path: '/x'),
  type: DioExceptionType.badResponse,
  response: Response(
    requestOptions: RequestOptions(path: '/x'),
    statusCode: status,
    data: body,
  ),
);

Map<String, dynamic> env(int s, String code, String message, [Object? details]) => {
  'success': false,
  'error': {'statusCode': s, 'code': code, 'message': message, 'details': ?details},
};

void main() {
  group('envelope mapping', () {
    test('validation 400 maps field errors by first word of each sentence', () {
      final e = ApiException.fromDio(
        badResponse(
          400,
          env(400, 'BAD_REQUEST', 'Validation failed', [
            'firstName should not be empty',
            'email must be an email',
            'password must be longer than or equal to 8 characters',
          ]),
        ),
      );
      expect(e.kind, ApiErrorKind.validation);
      expect(e.statusCode, 400);
      expect(e.code, 'BAD_REQUEST');
      expect(e.details, hasLength(3));
      expect(e.fieldErrors['firstName'], 'First name should not be empty');
      expect(e.fieldErrors['email'], 'Email must be an email');
      expect(e.fieldError('password'), contains('longer than or equal to 8'));
      expect(e.message, 'Please check the highlighted fields and try again.');
    });

    test('details may be {field,message} objects', () {
      final e = ApiException.fromEnvelope(
        400,
        env(400, 'BAD_REQUEST', 'Validation failed', [
          {'field': 'title', 'message': 'is too short'},
        ]),
      );
      expect(e.fieldErrors['title'], 'Title is too short');
    });

    test('401 uses the server message when specific, friendly default otherwise', () {
      expect(
        ApiException.fromEnvelope(401, env(401, 'UNAUTHORIZED', 'Unauthorized')).message,
        'Your session has ended. Sign in again.',
      );
      expect(
        ApiException.fromEnvelope(401, env(401, 'UNAUTHORIZED', 'Wrong email or password')).message,
        'Wrong email or password',
      );
    });

    test('403 / 404 / 409 friendly defaults', () {
      expect(
        ApiException.fromEnvelope(403, env(403, 'FORBIDDEN', 'Forbidden')).message,
        'You do not have permission to do that.',
      );
      expect(
        ApiException.fromEnvelope(404, env(404, 'NOT_FOUND', 'Not Found')).kind,
        ApiErrorKind.notFound,
      );
      expect(
        ApiException.fromEnvelope(404, env(404, 'NOT_FOUND', 'Not Found')).message,
        contains("couldn't find"),
      );
      final conflict = ApiException.fromEnvelope(
        409,
        env(409, 'CONFLICT', 'You already have a business'),
      );
      expect(conflict.kind, ApiErrorKind.conflict);
      expect(conflict.message, 'You already have a business');
    });

    test('429 generic vs service specific limit', () {
      final generic = ApiException.fromEnvelope(
        429,
        env(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests'),
      );
      expect(generic.kind, ApiErrorKind.rateLimited);
      expect(generic.message, 'Too many attempts. Please wait a moment and try again.');
      final specific = ApiException.fromEnvelope(
        429,
        env(429, 'NAME_CHANGE_LIMIT', 'You can change your name again on 5 Mar 2026.'),
      );
      expect(specific.code, 'NAME_CHANGE_LIMIT');
      expect(specific.message, 'You can change your name again on 5 Mar 2026.');
    });

    test('5xx never exposes server text or stack traces', () {
      final e = ApiException.fromEnvelope(
        500,
        env(
          500,
          'INTERNAL_ERROR',
          'TypeError: x is not a function\n  at Object.<anonymous> (file.ts:1)',
        ),
      );
      expect(e.kind, ApiErrorKind.server);
      expect(e.message, 'Something went wrong. Try again in a moment.');
      expect(e.message, isNot(contains('TypeError')));
    });

    test('non-envelope body still yields a safe exception', () {
      final e = ApiException.fromEnvelope(502, '<html>Bad gateway</html>');
      expect(e.kind, ApiErrorKind.server);
      expect(e.message, 'Something went wrong. Try again in a moment.');
    });
  });

  group('transport failures', () {
    DioException t(DioExceptionType type, {Object? error}) => DioException(
      requestOptions: RequestOptions(path: '/x'),
      type: type,
      error: error,
    );

    test('timeouts', () {
      for (final type in [
        DioExceptionType.connectionTimeout,
        DioExceptionType.receiveTimeout,
        DioExceptionType.sendTimeout,
      ]) {
        final e = ApiException.fromDio(t(type));
        expect(e.isTimeout, isTrue);
        expect(e.isConnectivity, isTrue);
      }
    });

    test('no network', () {
      expect(ApiException.fromDio(t(DioExceptionType.connectionError)).isNetwork, isTrue);
      final socket = ApiException.fromDio(
        t(DioExceptionType.unknown, error: const SocketException('Failed host lookup')),
      );
      expect(socket.isNetwork, isTrue);
      expect(socket.message, contains('No internet connection'));
    });

    test('wrapped ApiException is passed through', () {
      final inner = ApiException.sessionEnded;
      expect(ApiException.fromDio(t(DioExceptionType.unknown, error: inner)), same(inner));
    });

    test('friendlyError never leaks arbitrary exceptions', () {
      expect(friendlyError(StateError('secret stack')), ApiException.unknown.message);
    });
  });

  test('humanizeField', () {
    expect(ApiException.humanizeField('firstName'), 'First name');
    expect(ApiException.humanizeField('countryCode'), 'Country code');
  });
}
