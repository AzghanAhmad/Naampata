import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;

import '../constants/limits.dart';
import '../errors/api_exception.dart';

/// Resizes (max [maxSide] px on the long edge) and re-encodes as JPEG, lowering
/// quality until the result fits the 5 MB upload limit. Runs off the UI
/// isolate. Throws [ApiException] (validation) for unreadable images.
Future<Uint8List> compressImageForUpload(
  Uint8List bytes, {
  int maxSide = 1600,
  int maxBytes = FormLimits.uploadMaxBytes,
}) async {
  final result = await compute(_compress, _Job(bytes, maxSide, maxBytes));
  if (result == null) {
    throw const ApiException(
      kind: ApiErrorKind.validation,
      code: 'BAD_IMAGE',
      message: 'We could not read that image. Try a JPEG, PNG or WebP photo.',
    );
  }
  return result;
}

class _Job {
  const _Job(this.bytes, this.maxSide, this.maxBytes);
  final Uint8List bytes;
  final int maxSide;
  final int maxBytes;
}

Uint8List? _compress(_Job job) {
  final decoded = img.decodeImage(job.bytes);
  if (decoded == null) return null;
  var image = img.bakeOrientation(decoded);
  final longest = math.max(image.width, image.height);
  if (longest > job.maxSide) {
    image = image.width >= image.height
        ? img.copyResize(image, width: job.maxSide)
        : img.copyResize(image, height: job.maxSide);
  }
  var quality = 85;
  while (true) {
    final out = Uint8List.fromList(img.encodeJpg(image, quality: quality));
    if (out.length <= job.maxBytes || quality <= 40) {
      if (out.length > job.maxBytes) {
        image = img.copyResize(image, width: (image.width * 0.7).round());
        quality = 70;
        continue;
      }
      return out;
    }
    quality -= 15;
  }
}
