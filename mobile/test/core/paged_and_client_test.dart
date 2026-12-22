import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/api_client.dart';
import 'package:naampata_mobile/core/network/redacting_logger.dart';

import '../helpers/fakes.dart';

void main() {
  group('Paged', () {
    test('parses items and meta', () {
      final p = Paged<String>.fromResponse(
        const ApiResponse(
          [
            {'id': 'a'},
            {'id': 'b'},
          ],
          {'page': 2, 'limit': 2, 'total': 5, 'totalPages': 3, 'didYouMean': 'bakery'},
        ),
        (j) => j['id'] as String,
      );
      expect(p.items, ['a', 'b']);
      expect(p.page, 2);
      expect(p.total, 5);
      expect(p.totalPages, 3);
      expect(p.hasMore, isTrue);
      expect(p.meta['didYouMean'], 'bakery');
    });

    test('last page has no more; missing meta falls back safely', () {
      final last = Paged<int>.fromResponse(
        const ApiResponse(
          [
            {'n': 1},
          ],
          {'page': 3, 'limit': 2, 'total': 5, 'totalPages': 3},
        ),
        (j) => j['n'] as int,
      );
      expect(last.hasMore, isFalse);
      final bare = Paged<int>.fromResponse(const ApiResponse(null), (j) => 0);
      expect(bare.items, isEmpty);
      expect(bare.total, 0);
    });
  });

  group('ApiClient', () {
    test('appends nothing itself, unwraps envelope and getPaged parses meta', () async {
      final h = Harness((o) async {
        expect(o.baseUrl, 'http://test.local/api/v1');
        expect(o.headers['User-Agent'], 'NAAMPATAMobile/1.0.0 (Android)');
        return ok(
          [
            {'id': 'x'},
          ],
          meta: {'page': 1, 'limit': 20, 'total': 1, 'totalPages': 1},
        );
      });
      final page = await h.api.getPaged<String>(
        '/search',
        (j) => j['id'] as String,
        auth: AuthMode.none,
        query: {'q': 'bakery', 'page': 1, 'empty': '', 'none': null},
      );
      expect(page.items, ['x']);
      expect(h.adapter.requests.single.queryParameters, {'q': 'bakery', 'page': 1});
    });

    test('x-viewer-key only when requested; Opt sends token, none does not', () async {
      final h = Harness((o) async => ok(null));
      await h.signInWith();
      await h.api.get('/a', auth: AuthMode.none);
      await h.api.get('/b', auth: AuthMode.optional, viewerKey: true);
      expect(h.adapter.requests[0].headers['Authorization'], isNull);
      expect(h.adapter.requests[0].headers['x-viewer-key'], isNull);
      expect(h.adapter.requests[1].headers['Authorization'], 'Bearer old');
      expect(h.adapter.requests[1].headers['x-viewer-key'], 'viewer-123');
    });

    test('error envelope becomes ApiException', () async {
      final h = Harness((o) async => errorBody(404, 'NOT_FOUND', 'Business not found'));
      await expectLater(
        h.api.get('/businesses/1', auth: AuthMode.none),
        throwsA(isA<ApiException>().having((e) => e.message, 'message', 'Business not found')),
      );
    });

    test('upload sends multipart field "file" and returns url', () async {
      final h = Harness((o) async {
        expect(o.data, isA<FormData>());
        expect((o.data as FormData).files.single.key, 'file');
        return jsonBody(201, {
          'success': true,
          'data': {'url': 'https://cdn.example/a.jpg'},
        });
      });
      await h.signInWith();
      final url = await h.api.uploadImage(Uint8List.fromList([1, 2, 3]));
      expect(url, 'https://cdn.example/a.jpg');
    });

    test('upload rejects > 5 MB before sending', () async {
      final h = Harness((o) async => ok(null));
      await expectLater(
        h.api.uploadImage(Uint8List(5 * 1024 * 1024 + 1)),
        throwsA(isA<ApiException>()),
      );
      expect(h.adapter.requests, isEmpty);
    });
  });

  test('redact hides secrets recursively', () {
    final r = redact({
      'Authorization': 'Bearer abc',
      'body': {
        'password': 'p',
        'nested': [
          {'refreshToken': 'r', 'ok': 1},
        ],
      },
    }) as Map;
    expect(r['Authorization'], '***');
    expect((r['body'] as Map)['password'], '***');
    expect((((r['body'] as Map)['nested'] as List).first as Map)['refreshToken'], '***');
    expect((((r['body'] as Map)['nested'] as List).first as Map)['ok'], 1);
  });
}
