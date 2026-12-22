import 'dart:typed_data';

import '../../../core/network/api_client.dart';
import '../../../core/network/image_compress.dart';
import '../domain/profile_models.dart';

/// `PATCH /users/me`, `GET /places/countries`, avatar upload.
class ProfileRepository {
  ProfileRepository(this._api);
  final ApiClient _api;

  /// Sends ONLY the given fields (the API rejects unknown ones). The caller
  /// then reloads the account (`AuthController.refreshUser`).
  Future<void> update(Map<String, Object?> fields) async {
    await _api.patch('/users/me', body: fields);
  }

  Future<List<Country>> countries() async {
    final data = await _api.get('/places/countries', auth: AuthMode.none);
    final list = data is List ? data : const [];
    return list
        .whereType<Map>()
        .map((e) => Country.fromJson(Map<String, dynamic>.from(e)))
        .where((c) => c.code.isNotEmpty && c.name.isNotEmpty)
        .toList()
      ..sort((a, b) => a.name.compareTo(b.name));
  }

  /// Compresses, uploads (`POST /uploads`) and returns the public URL. The
  /// caller PATCHes `avatarUrl` with it.
  Future<String> uploadAvatar(Uint8List bytes) async {
    final jpeg = await compressImageForUpload(bytes, maxSide: 800);
    return _api.uploadImage(jpeg);
  }
}
