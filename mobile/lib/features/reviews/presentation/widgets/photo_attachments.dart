import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../data/review_repository.dart';

/// Thumbnails of already-uploaded photo URLs + an "Add photo" tile.
/// Picks from the gallery, compresses, uploads (`POST /uploads`) and reports
/// the new URL list through [onChanged]. [onBusyChanged] tells the form to
/// disable Submit while uploads run.
class PhotoAttachments extends ConsumerStatefulWidget {
  const PhotoAttachments({
    super.key,
    required this.urls,
    required this.onChanged,
    required this.max,
    this.onBusyChanged,
    this.label = 'Photos',
  });

  final List<String> urls;
  final ValueChanged<List<String>> onChanged;
  final int max;
  final ValueChanged<bool>? onBusyChanged;
  final String label;

  @override
  ConsumerState<PhotoAttachments> createState() => _PhotoAttachmentsState();
}

class _PhotoAttachmentsState extends ConsumerState<PhotoAttachments> {
  int _uploading = 0;

  Future<void> _add() async {
    final remaining = widget.max - widget.urls.length - _uploading;
    if (remaining <= 0) return;
    final uploader = ref.read(photoUploaderProvider);
    try {
      final picked = await uploader.pick(remaining);
      if (picked.isEmpty || !mounted) return;
      setState(() => _uploading += picked.length);
      widget.onBusyChanged?.call(true);
      var urls = [...widget.urls];
      for (final bytes in picked) {
        try {
          final url = await uploader.upload(bytes);
          urls = [...urls, url];
          if (mounted) widget.onChanged(urls);
        } catch (e) {
          if (mounted) AppToast.error(context, e);
        } finally {
          if (mounted) setState(() => _uploading--);
        }
      }
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted && _uploading == 0) widget.onBusyChanged?.call(false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final full = widget.urls.length + _uploading >= widget.max;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '${widget.label} (up to ${widget.max})',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (var i = 0; i < widget.urls.length; i++)
              Stack(
                clipBehavior: Clip.none,
                children: [
                  NetworkImageBox(
                    url: widget.urls[i],
                    width: 80,
                    height: 80,
                    semanticLabel: 'Photo ${i + 1}',
                  ),
                  Positioned(
                    right: -10,
                    top: -10,
                    child: IconButton.filled(
                      tooltip: 'Remove photo ${i + 1}',
                      style: IconButton.styleFrom(
                        backgroundColor: AppColors.navy900,
                        minimumSize: const Size(48, 48),
                      ),
                      iconSize: 16,
                      onPressed: () =>
                          widget.onChanged([...widget.urls.take(i), ...widget.urls.skip(i + 1)]),
                      icon: const Icon(Icons.close_rounded, color: Colors.white),
                    ),
                  ),
                ],
              ),
            for (var i = 0; i < _uploading; i++)
              const SizedBox(
                width: 80,
                height: 80,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: AppColors.slate100,
                    borderRadius: BorderRadius.all(Radius.circular(12)),
                  ),
                  child: Center(
                    child: SizedBox(
                      width: 22,
                      height: 22,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  ),
                ),
              ),
            if (!full)
              Semantics(
                button: true,
                label: 'Add photo',
                child: InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: _add,
                  child: Container(
                    width: 80,
                    height: 80,
                    decoration: BoxDecoration(
                      border: Border.all(color: AppColors.line),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.add_a_photo_outlined, color: AppColors.muted),
                        SizedBox(height: 4),
                        Text('Add', style: TextStyle(color: AppColors.muted, fontSize: 12)),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}
