import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/image_compress.dart';
import '../../../core/providers.dart';

enum PhotoSource { gallery, camera }

/// Picks a photo (gallery or camera) and uploads it with `POST /uploads`
/// (resized to 1600 px, JPEG, always <= 5 MB). Overridable in tests.
class ChatPhotoPicker {
  ChatPhotoPicker(this._api, {ImagePicker? picker})
    : _picker = picker ?? ImagePicker();
  final ApiClient _api;
  final ImagePicker _picker;

  /// Raw bytes of the chosen photo, or null when the user cancelled.
  /// Throws [ApiException] with a readable message when access is denied.
  Future<Uint8List?> pick(PhotoSource source) async {
    try {
      final file = await _picker.pickImage(
        source: source == PhotoSource.camera
            ? ImageSource.camera
            : ImageSource.gallery,
        maxWidth: 3000,
        maxHeight: 3000,
      );
      return await file?.readAsBytes();
    } on PlatformException catch (e) {
      final camera = source == PhotoSource.camera;
      throw ApiException(
        kind: ApiErrorKind.validation,
        code: 'PHOTO_ACCESS',
        message: e.code.contains('denied')
            ? (camera
                  ? 'Camera access is off. Allow it in your phone settings to take a photo.'
                  : 'Photo access is off. Allow it in your phone settings to choose a photo.')
            : 'We could not open ${camera ? 'the camera' : 'your photos'}. Try again.',
      );
    }
  }

  /// Compresses then uploads; returns the public URL.
  Future<String> upload(Uint8List bytes) async =>
      _api.uploadImage(await compressImageForUpload(bytes));
}

final chatPhotoPickerProvider = Provider<ChatPhotoPicker>(
  (ref) => ChatPhotoPicker(ref.watch(apiClientProvider)),
);
