import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../businesses/presentation/widgets/photo_viewer.dart';
import '../../saved/presentation/saved_providers.dart';
import '../../search/data/search_repository.dart';
import '../data/listings_repository.dart';
import '../domain/listing_details.dart';
import '../domain/listing_models.dart';
import 'listing_card.dart';
import 'listings_providers.dart';

/// One post: media, title, business, dates, details, save, report.
class ListingScreen extends ConsumerWidget {
  const ListingScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(listingProvider(id));
    final notFound =
        value.hasError &&
        value.error is ApiException &&
        (value.error as ApiException).kind == ApiErrorKind.notFound;
    return Scaffold(
      appBar: AppBar(),
      body: notFound
          ? const EmptyState(
              title: 'This post is no longer available',
              message: 'It may have ended or been removed.',
              icon: Icons.search_off_rounded,
            )
          : AsyncValueView<Listing>(
              value: value,
              onRetry: () => ref.invalidate(listingProvider(id)),
              loading: const LoadingView(),
              data: (l) => _ListingBody(listing: l),
            ),
    );
  }
}

class _ListingBody extends ConsumerWidget {
  const _ListingBody({required this.listing});
  final Listing listing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = listing;
    final t = Theme.of(context).textTheme;
    final tree = ref.watch(categoriesProvider).value;
    final category = tree?.byId(l.categoryId)?.name;
    final rows = buildDetailRows(l.details);
    final time = listingTimeText(l);
    final isAuction = l.kind == ListingKind.auction;
    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        if (l.media.isNotEmpty) _Carousel(urls: [for (final m in l.media) m.url], title: l.title),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                children: [
                  AppBadge(
                    l.kind.noun[0].toUpperCase() + l.kind.noun.substring(1),
                    tone: BadgeTone.brand,
                  ),
                  if (category != null) AppBadge(category, tone: BadgeTone.navy),
                ],
              ),
              const SizedBox(height: 8),
              Text(l.title, style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
              if (l.business != null) ...[
                const SizedBox(height: 4),
                InkWell(
                  onTap: l.business!.slug.isEmpty
                      ? null
                      : () => context.push('/business/${l.business!.slug}'),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 48),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        l.business!.name,
                        style: t.titleSmall?.copyWith(
                          color: AppColors.brand700,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
              if (time != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(time, style: t.titleSmall?.copyWith(color: AppColors.brand700)),
                ),
              if (l.description != null) Text(l.description!, style: t.bodyLarge),
              const SizedBox(height: 16),
              _Facts(listing: l, rows: rows),
              const SizedBox(height: 12),
              Text(
                isAuction
                    ? 'This auction was posted by the business. NAAMPATA is not the auctioneer and does not take bids, deposits or payments.'
                    : 'NAAMPATA does not arrange, advise on, or handle the deal or any payment. Check the business, the details and the terms before you decide, pay or sign anything.',
                style: t.bodySmall?.copyWith(color: AppColors.muted),
              ),
              const SizedBox(height: 16),
              _SaveReportRow(listing: l),
            ],
          ),
        ),
      ],
    );
  }
}

class _Facts extends StatelessWidget {
  const _Facts({required this.listing, required this.rows});
  final Listing listing;
  final List<DetailRow> rows;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    final all = <DetailRow>[
      if (l.startsAt != null)
        DetailRow(
          l.kind == ListingKind.event
              ? 'Event starts'
              : (l.kind == ListingKind.auction ? 'Auction starts' : 'Starts'),
          formatDateTime(l.startsAt!),
        ),
      if (l.endsAt != null)
        DetailRow(
          l.kind == ListingKind.event
              ? 'Event ends'
              : (l.kind == ListingKind.opportunity ? 'Open until' : 'Ends'),
          formatDateTime(l.endsAt!),
        ),
      ...rows,
    ];
    if (all.isEmpty) return const SizedBox.shrink();
    final t = Theme.of(context).textTheme;
    return AppCard(
      child: Column(
        children: [
          for (final r in all)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 130,
                    child: Text(r.label, style: t.bodySmall?.copyWith(color: AppColors.muted)),
                  ),
                  Expanded(
                    child: r.link
                        ? InkWell(
                            onTap: () => launchUrl(
                              Uri.parse(r.value.trim()),
                              mode: LaunchMode.externalApplication,
                            ),
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(minHeight: 32),
                              child: Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      r.value,
                                      style: t.bodyMedium?.copyWith(
                                        color: AppColors.brand700,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 4),
                                  const Icon(
                                    Icons.open_in_new_rounded,
                                    size: 14,
                                    color: AppColors.brand700,
                                  ),
                                ],
                              ),
                            ),
                          )
                        : Text(r.value, style: t.bodyMedium),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Carousel extends StatefulWidget {
  const _Carousel({required this.urls, required this.title});
  final List<String> urls;
  final String title;

  @override
  State<_Carousel> createState() => _CarouselState();
}

class _CarouselState extends State<_Carousel> {
  int _i = 0;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      SizedBox(
        height: 260,
        child: PageView.builder(
          itemCount: widget.urls.length,
          onPageChanged: (i) => setState(() => _i = i),
          itemBuilder: (context, i) => GestureDetector(
            onTap: () => showPhotoViewer(context, widget.urls, initial: i),
            child: NetworkImageBox(
              url: widget.urls[i],
              radius: 0,
              semanticLabel: '${widget.title}, photo ${i + 1} of ${widget.urls.length}',
            ),
          ),
        ),
      ),
      if (widget.urls.length > 1)
        Positioned(
          right: 12,
          bottom: 12,
          child: AppBadge('${_i + 1} / ${widget.urls.length}', tone: BadgeTone.navy),
        ),
    ],
  );
}

class _SaveReportRow extends ConsumerStatefulWidget {
  const _SaveReportRow({required this.listing});
  final Listing listing;

  @override
  ConsumerState<_SaveReportRow> createState() => _SaveReportRowState();
}

class _SaveReportRowState extends ConsumerState<_SaveReportRow> {
  bool _busy = false;

  Future<void> _toggle(bool saved) async {
    if (ref.read(currentUserProvider) == null) {
      context.push(Routes.loginReturning('/listing/${widget.listing.id}'));
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      AppToast.show(context, 'You need internet to save this.', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(listingsRepositoryProvider).setSaved(widget.listing.id, !saved);
      ref.invalidate(listingSavedProvider(widget.listing.id));
      invalidateEngagementLists(ref);
      if (mounted) AppToast.show(context, saved ? 'Removed from saved' : 'Saved');
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final saved = ref.watch(listingSavedProvider(widget.listing.id)).value ?? false;
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        AppButton(
          label: saved ? 'Saved' : 'Save',
          icon: saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
          variant: AppButtonVariant.outline,
          expand: false,
          loading: _busy,
          onPressed: () => _toggle(saved),
        ),
        AppButton(
          label: 'Report',
          icon: Icons.flag_outlined,
          variant: AppButtonVariant.ghost,
          expand: false,
          onPressed: () => context.push('/report?targetType=LISTING&targetId=${widget.listing.id}'),
        ),
      ],
    );
  }
}
