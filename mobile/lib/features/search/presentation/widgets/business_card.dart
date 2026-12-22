import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/extensions/formatting.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../../businesses/presentation/widgets/contact_buttons.dart';
import '../../domain/search_models.dart';

String distanceText(double km) =>
    km < 1 ? '${(km * 1000).round()} m away' : '${km.toStringAsFixed(km < 10 ? 1 : 0)} km away';

/// One search / category result.
class BusinessCard extends StatelessWidget {
  const BusinessCard({super.key, required this.business});
  final BusinessSummary business;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final b = business;
    final meta = <String>[
      if (b.categoryName != null) b.categoryName!,
      if (b.placeLine.isNotEmpty) b.placeLine,
    ];
    return AppCard(
      onTap: b.slug.isEmpty ? null : () => context.push('/business/${b.slug}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              NetworkImageBox(
                url: b.thumbnailUrl,
                width: 64,
                height: 64,
                fallbackIcon: Icons.storefront_outlined,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(b.name, style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
                    if (meta.isNotEmpty)
                      Text(meta.join(' · '), style: t.bodySmall?.copyWith(color: AppColors.muted)),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        if (b.ratingCount > 0 && b.ratingAverage != null) ...[
                          StarRating(rating: b.ratingAverage!, size: 14),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              '${b.ratingAverage!.toStringAsFixed(1)} (${countLabel('review', b.ratingCount)})',
                              style: t.bodySmall,
                            ),
                          ),
                        ] else
                          Text(
                            'No reviews yet',
                            style: t.bodySmall?.copyWith(color: AppColors.muted),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (b.priceRange != null) AppBadge(priceRangeLabel(b.priceRange)),
              if (b.openNow == true) const AppBadge('Open now', tone: BadgeTone.success, dot: true),
              if (b.distanceKm != null) Text(distanceText(b.distanceKm!), style: t.bodySmall),
            ],
          ),
          if (!b.contact.isEmpty) ...[
            const SizedBox(height: 10),
            ContactButtons(
              phone: b.contact.phone,
              whatsapp: b.contact.whatsapp,
              email: b.contact.email,
              countryCode: b.countryCode,
              compact: true,
            ),
          ],
        ],
      ),
    );
  }
}
