import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/image_compress.dart';
import '../../../core/providers.dart';
import '../domain/review_models.dart';

Map<String, dynamic> _asMap(Object? data) =>
    data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{};

class ReviewRepository {
  ReviewRepository(this._api);
  final ApiClient _api;

  Future<Paged<Review>> list({
    String? businessId,
    String? listingId,
    ReviewSort sort = ReviewSort.newest,
    int page = 1,
  }) => _api.getPaged(
    '/reviews',
    Review.fromJson,
    query: {
      'businessId': businessId,
      'listingId': listingId,
      'sort': sort.api,
      'page': page,
      'limit': 10,
    },
    auth: AuthMode.optional,
  );

  Future<Paged<Review>> mine({ReviewStatus? status, int page = 1}) => _api.getPaged(
    '/reviews/mine',
    Review.fromJson,
    query: {'status': status?.api, 'page': page, 'limit': 20},
  );

  Future<Review> byId(String id) async =>
      Review.fromJson(_asMap(await _api.get('/reviews/$id', auth: AuthMode.optional)));

  Future<RatingSummary?> summary({String? businessId, String? slug}) async {
    final path = businessId != null ? '/businesses/$businessId' : '/businesses/by-slug/$slug';
    final data = await _api.get(path, auth: AuthMode.optional);
    if (data is! Map) return null;
    return RatingSummary.fromJson(Map<String, dynamic>.from(data));
  }

  Future<Review> create({
    String? businessId,
    String? listingId,
    required int rating,
    String? body,
    List<String> photoUrls = const [],
  }) async => Review.fromJson(
    _asMap(
      await _api.post(
        '/reviews',
        body: {
          'businessId': ?businessId,
          'listingId': ?listingId,
          'rating': rating,
          if (body != null && body.trim().isNotEmpty) 'body': body.trim(),
          if (photoUrls.isNotEmpty) 'photoUrls': photoUrls,
        },
      ),
    ),
  );

  Future<Review> update(
    String id, {
    required int rating,
    String? body,
    required List<String> photoUrls,
  }) async => Review.fromJson(
    _asMap(
      await _api.patch(
        '/reviews/$id',
        body: {'rating': rating, 'body': (body ?? '').trim(), 'photoUrls': photoUrls},
      ),
    ),
  );

  Future<void> delete(String id) async {
    await _api.delete('/reviews/$id');
  }

  Future<void> toggleHelpful(String id) async {
    await _api.post('/reviews/$id/helpful');
  }

  Future<void> report(String id, ReportReason reason, {String? note}) async {
    await _api.post(
      '/reviews/$id/report',
      body: {'reason': reason.api, if (note != null && note.trim().isNotEmpty) 'note': note.trim()},
    );
  }
}

final reviewRepositoryProvider = Provider<ReviewRepository>(
  (ref) => ReviewRepository(ref.watch(apiClientProvider)),
);

/// Picks and uploads photos (`POST /uploads`). Overridable in tests.
class PhotoUploader {
  PhotoUploader(this._api, {ImagePicker? picker}) : _picker = picker ?? ImagePicker();
  final ApiClient _api;
  final ImagePicker _picker;

  /// Opens the gallery; returns raw bytes of up to [max] images.
  Future<List<Uint8List>> pick(int max) async {
    if (max <= 0) return const [];
    final files = max == 1
        ? [?await _picker.pickImage(source: ImageSource.gallery)]
        : await _picker.pickMultiImage(limit: max);
    final out = <Uint8List>[];
    for (final f in files.take(max)) {
      out.add(await f.readAsBytes());
    }
    return out;
  }

  /// Compresses then uploads; returns the public URL.
  Future<String> upload(Uint8List bytes) async =>
      _api.uploadImage(await compressImageForUpload(bytes));
}

final photoUploaderProvider = Provider<PhotoUploader>(
  (ref) => PhotoUploader(ref.watch(apiClientProvider)),
);
