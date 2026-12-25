import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../businesses/presentation/widgets/photo_viewer.dart';
import '../data/chat_photo.dart';
import '../domain/chat_models.dart';

/// Asks Gallery or Camera. Null when dismissed.
Future<PhotoSource?> chooseChatPhotoSource(BuildContext context) =>
    showAppBottomSheet<PhotoSource>(
      context,
      isScrollControlled: false,
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.photo_library_outlined),
            title: const Text('Choose from gallery'),
            onTap: () => Navigator.of(ctx).pop(PhotoSource.gallery),
          ),
          ListTile(
            leading: const Icon(Icons.photo_camera_outlined),
            title: const Text('Take a photo'),
            onTap: () => Navigator.of(ctx).pop(PhotoSource.camera),
          ),
          const SizedBox(height: 8),
        ],
      ),
    );

/// Picks a photo through [picker]; shows a toast and returns null on failure.
Future<Uint8List?> pickChatPhoto(
  BuildContext context,
  ChatPhotoPicker picker,
) async {
  final source = await chooseChatPhotoSource(context);
  if (source == null || !context.mounted) return null;
  try {
    return await picker.pick(source);
  } catch (e) {
    if (context.mounted) AppToast.error(context, e);
    return null;
  }
}

/// Small preview of the photo about to be sent, with a remove button.
class PendingPhotoChip extends StatelessWidget {
  const PendingPhotoChip({
    super.key,
    required this.bytes,
    required this.onRemove,
  });
  final Uint8List bytes;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerLeft,
    child: SizedBox(
      width: 76,
      height: 68,
      child: Stack(
        children: [
          Positioned(
            left: 0,
            bottom: 0,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: Image.memory(
                bytes,
                width: 64,
                height: 64,
                fit: BoxFit.cover,
              ),
            ),
          ),
          Positioned(
            right: 0,
            top: 0,
            child: Semantics(
              button: true,
              label: 'Remove photo',
              child: GestureDetector(
                key: const ValueKey('remove-photo'),
                onTap: onRemove,
                child: const CircleAvatar(
                  radius: 12,
                  backgroundColor: AppColors.navy900,
                  child: Icon(Icons.close, size: 14, color: Colors.white),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Photo inside a bubble: rounded, 4:3 reserved, tap opens the zoomable viewer.
class ChatBubbleImage extends StatelessWidget {
  const ChatBubbleImage({super.key, required this.message});
  final ChatMessage message;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final url = m.imageUrl;
    final Widget image;
    if (m.localImage != null) {
      image = Image.memory(m.localImage!, fit: BoxFit.cover);
    } else {
      image = CachedNetworkImage(
        imageUrl: url ?? '',
        fit: BoxFit.cover,
        placeholder: (_, _) => const ColoredBox(color: AppColors.slate100),
        errorWidget: (_, _, _) => const ColoredBox(
          color: AppColors.slate100,
          child: Center(
            child: Icon(
              Icons.broken_image_outlined,
              color: AppColors.placeholder,
            ),
          ),
        ),
      );
    }
    final sending = m.state == SendState.sending;
    return Semantics(
      image: true,
      label: 'Photo sent in chat',
      child: GestureDetector(
        onTap: m.isLocal || url == null
            ? null
            : () => showPhotoViewer(context, [url]),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: AspectRatio(
            aspectRatio: 4 / 3,
            child: Stack(
              fit: StackFit.expand,
              children: [
                image,
                if (sending)
                  const ColoredBox(
                    color: Color(0x66000000),
                    child: Center(
                      child: SizedBox(
                        width: 28,
                        height: 28,
                        child: CircularProgressIndicator(
                          strokeWidth: 3,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
