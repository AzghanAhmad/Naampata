import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/listing_models.dart';

/// `Expires in 4 hours` for ends, `Starts 5 Mar 2026, 3:05 pm` for starts.
String? listingTimeText(Listing l, {DateTime? now}) {
  final end = l.endsAt;
  if (end != null && l.kind != ListingKind.event) return expiryText(end, now: now);
  final start = l.startsAt;
  if (start != null) {
    final n = now ?? DateTime.now();
    return start.isAfter(n)
        ? 'Starts ${formatDateTime(start)}'
        : (end != null ? expiryText(end, now: now) : 'Started ${formatDateTime(start)}');
  }
  if (end != null) return expiryText(end, now: now);
  return null;
}

class ListingCard extends StatelessWidget {
  const ListingCard({super.key, required this.listing});
  final Listing listing;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final l = listing;
    final time = listingTimeText(l);
    return AppCard(
      onTap: () => context.push('/listing/${l.id}'),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          NetworkImageBox(
            url: l.firstImage,
            width: 80,
            height: 80,
            fallbackIcon: Icons.local_offer_outlined,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AppBadge(
                  l.kind.noun[0].toUpperCase() + l.kind.noun.substring(1),
                  tone: BadgeTone.brand,
                ),
                const SizedBox(height: 4),
                Text(l.title, style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
                if (l.business != null)
                  Text(
                    [
                      l.business!.name,
                      if (l.business!.placeLine.isNotEmpty) l.business!.placeLine,
                    ].join(' · '),
                    style: t.bodySmall?.copyWith(color: AppColors.muted),
                  ),
                if (time != null) Text(time, style: t.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
