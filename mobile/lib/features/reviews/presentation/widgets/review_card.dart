import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/extensions/formatting.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../domain/review_models.dart';

/// One review. Actions are optional: pass only what applies.
class ReviewCard extends StatelessWidget {
  const ReviewCard({
    super.key,
    required this.review,
    this.showTarget = false,
    this.onHelpful,
    this.onReport,
    this.onEdit,
    this.onDelete,
    this.onTap,
  });

  final Review review;

  /// Show the business / listing name (My reviews).
  final bool showTarget;
  final VoidCallback? onHelpful;
  final VoidCallback? onReport;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;
  final VoidCallback? onTap;

  void _showPhoto(BuildContext context, String url) {
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        child: Stack(
          children: [
            InteractiveViewer(
              child: NetworkImageBox(url: url, radius: 0, fit: BoxFit.contain, height: 360),
            ),
            Positioned(
              right: 0,
              top: 0,
              child: IconButton(
                tooltip: 'Close photo',
                onPressed: () => Navigator.of(ctx).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final r = review;
    final date = r.createdAt == null ? '' : relativeTime(r.createdAt!);
    return AppCard(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (showTarget && r.targetName != null) ...[
            Text(r.targetName!, style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
          ],
          Row(
            children: [
              AppAvatar(name: r.authorName, size: 36),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      r.authorName,
                      style: t.titleSmall,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      [
                        date,
                        if (r.editedAt != null) 'edited',
                      ].where((e) => e.isNotEmpty).join(' · '),
                      style: t.bodySmall?.copyWith(color: AppColors.muted),
                    ),
                  ],
                ),
              ),
              if (r.status != ReviewStatus.published)
                AppBadge(
                  r.status.label,
                  tone: switch (r.status) {
                    ReviewStatus.checking => BadgeTone.warning,
                    ReviewStatus.removed || ReviewStatus.deleted => BadgeTone.danger,
                    _ => BadgeTone.neutral,
                  },
                ),
            ],
          ),
          const SizedBox(height: 8),
          StarRating(rating: r.rating.toDouble(), size: 18),
          if ((r.body ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(r.body!.trim(), style: t.bodyMedium),
          ],
          if (r.photos.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (i, p) in r.photos.indexed)
                  InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: () => _showPhoto(context, p.url),
                    child: NetworkImageBox(
                      url: p.url,
                      width: 72,
                      height: 72,
                      semanticLabel: 'Review photo ${i + 1}',
                    ),
                  ),
              ],
            ),
          ],
          if (r.reply != null) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.navy50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Reply from the business',
                    style: t.labelMedium?.copyWith(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(r.reply!.body, style: t.bodyMedium),
                ],
              ),
            ),
          ],
          if (onHelpful != null || onReport != null || onEdit != null || onDelete != null) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 4,
              children: [
                if (onHelpful != null)
                  TextButton.icon(
                    onPressed: onHelpful,
                    icon: Icon(
                      r.markedHelpful ? Icons.thumb_up_alt : Icons.thumb_up_alt_outlined,
                      size: 18,
                    ),
                    label: Text(r.helpfulCount > 0 ? 'Helpful · ${r.helpfulCount}' : 'Helpful'),
                    style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  ),
                if (onReport != null)
                  TextButton.icon(
                    onPressed: onReport,
                    icon: const Icon(Icons.flag_outlined, size: 18),
                    label: const Text('Report'),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      foregroundColor: AppColors.muted,
                    ),
                  ),
                if (onEdit != null)
                  TextButton.icon(
                    onPressed: onEdit,
                    icon: const Icon(Icons.edit_outlined, size: 18),
                    label: const Text('Edit'),
                    style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  ),
                if (onDelete != null)
                  TextButton.icon(
                    onPressed: onDelete,
                    icon: const Icon(Icons.delete_outline, size: 18),
                    label: const Text('Delete'),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      foregroundColor: AppColors.danger,
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
