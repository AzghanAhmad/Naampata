import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/review_models.dart';
import 'reviews_providers.dart';
import 'widgets/report_review_sheet.dart';
import 'widgets/review_card.dart';

/// `/business/:slug/reviews`: rating headline, sort chips, review list.
class BusinessReviewsScreen extends ConsumerStatefulWidget {
  const BusinessReviewsScreen({super.key, required this.slug, this.businessId, this.businessName});

  final String slug;
  final String? businessId;
  final String? businessName;

  @override
  ConsumerState<BusinessReviewsScreen> createState() => _BusinessReviewsScreenState();
}

class _BusinessReviewsScreenState extends ConsumerState<BusinessReviewsScreen> {
  ReviewSort _sort = ReviewSort.newest;

  String _signInRoute() => Routes.loginReturning(GoRouterState.of(context).uri.toString());

  @override
  Widget build(BuildContext context) {
    final summaryAsync = ref.watch(
      ratingSummaryProvider((businessId: widget.businessId, slug: widget.slug)),
    );
    final summary = summaryAsync.value;
    final businessId = widget.businessId ?? summary?.businessId;
    final name = summary?.name.isNotEmpty == true ? summary!.name : widget.businessName;
    final me = ref.watch(currentUserProvider);

    Widget body;
    if (businessId == null) {
      body = summaryAsync.hasError
          ? ErrorState(
              error: summaryAsync.error,
              onRetry: () => ref.invalidate(ratingSummaryProvider),
            )
          : const SkeletonList();
    } else {
      final query = (businessId: businessId, listingId: null, sort: _sort);
      final state = ref.watch(targetReviewsProvider(query));
      final n = ref.read(targetReviewsProvider(query).notifier);
      body = PagedListView<Review>(
        value: state,
        onRefresh: () async {
          ref.invalidate(ratingSummaryProvider);
          await n.refresh();
        },
        onLoadMore: n.loadMore,
        emptyTitle: _sort == ReviewSort.withPhotos ? 'No reviews with photos' : 'No reviews yet',
        emptyMessage: 'Be the first to share how it went.',
        emptyIcon: Icons.rate_review_outlined,
        emptyActionLabel: 'Write a review',
        onEmptyAction: () => _write(businessId, name),
        header: _Header(summary: summary, sort: _sort, onSort: (s) => setState(() => _sort = s)),
        itemBuilder: (context, r, i) {
          final mine = me != null && r.authorId == me.id;
          return ReviewCard(
            review: r,
            onHelpful: mine ? null : () => _helpful(n, r),
            onReport: mine ? null : () => _report(r),
            onEdit: mine ? () => context.push('/reviews/${r.id}/edit') : null,
          );
        },
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(
          name == null || name.isEmpty ? 'Reviews' : 'Reviews · $name',
          overflow: TextOverflow.ellipsis,
        ),
        actions: [
          if (businessId != null)
            TextButton(
              onPressed: () => _write(businessId, name),
              child: const Text('Write a review'),
            ),
        ],
      ),
      body: SafeArea(child: body),
    );
  }

  void _write(String businessId, String? name) {
    if (ref.read(currentUserProvider) == null) {
      context.go(_signInRoute());
      return;
    }
    final q = Uri(
      path: '/reviews/new',
      queryParameters: {'businessId': businessId, 'businessName': ?name},
    );
    context.push(q.toString());
  }

  Future<void> _helpful(TargetReviewsNotifier n, Review r) async {
    if (ref.read(currentUserProvider) == null) {
      context.go(_signInRoute());
      return;
    }
    try {
      await n.toggleHelpful(r);
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    }
  }

  Future<void> _report(Review r) async {
    if (ref.read(currentUserProvider) == null) {
      context.go(_signInRoute());
      return;
    }
    await showReportReviewSheet(context, ref, r);
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.summary, required this.sort, required this.onSort});
  final RatingSummary? summary;
  final ReviewSort sort;
  final ValueChanged<ReviewSort> onSort;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final s = summary;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (s != null)
          AppCard(
            child: Row(
              children: [
                Text(
                  s.count == 0 ? '–' : s.average.toStringAsFixed(1),
                  style: t.displaySmall?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      StarRating(rating: s.average, size: 20),
                      const SizedBox(height: 4),
                      Text(
                        s.count == 0 ? 'No reviews yet' : countLabel('review', s.count),
                        style: t.bodyMedium?.copyWith(color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final o in ReviewSort.values)
              ChoiceChip(label: Text(o.label), selected: sort == o, onSelected: (_) => onSort(o)),
          ],
        ),
      ],
    );
  }
}
