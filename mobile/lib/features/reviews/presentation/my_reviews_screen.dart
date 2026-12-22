import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/review_repository.dart';
import '../domain/review_models.dart';
import 'reviews_providers.dart';
import 'widgets/review_card.dart';

/// `/account/reviews`: the signed-in user's own reviews with status chips.
class MyReviewsScreen extends ConsumerStatefulWidget {
  const MyReviewsScreen({super.key});

  @override
  ConsumerState<MyReviewsScreen> createState() => _MyReviewsScreenState();
}

class _MyReviewsScreenState extends ConsumerState<MyReviewsScreen> {
  ReviewStatus? _status;

  static const _filters = <(String, ReviewStatus?)>[
    ('All', null),
    ('Published', ReviewStatus.published),
    ('Checking', ReviewStatus.checking),
    ('Removed', ReviewStatus.removed),
  ];

  Future<void> _delete(Review r) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this review?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(reviewRepositoryProvider).delete(r.id);
      invalidateReviews(ref);
      if (mounted) AppToast.show(context, 'Your review was deleted.');
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthGate(
      message: 'Sign in to see your reviews.',
      child: Scaffold(
        appBar: AppBar(title: const Text('My reviews')),
        body: SafeArea(
          child: Column(
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Row(
                  children: [
                    for (final (label, s) in _filters)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(label),
                          selected: _status == s,
                          onSelected: (_) => setState(() => _status = s),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(child: _list()),
            ],
          ),
        ),
      ),
    );
  }

  Widget _list() {
    final state = ref.watch(myReviewsProvider(_status));
    final n = ref.read(myReviewsProvider(_status).notifier);
    return PagedListView<Review>(
      value: state,
      onRefresh: n.refresh,
      onLoadMore: n.loadMore,
      emptyTitle: _status == null ? 'No reviews yet' : 'No ${_status!.label.toLowerCase()} reviews',
      emptyMessage: 'Reviews you write show up here. Open a business to leave one.',
      emptyIcon: Icons.rate_review_outlined,
      itemBuilder: (context, r, i) => ReviewCard(
        review: r,
        showTarget: true,
        onEdit: r.status == ReviewStatus.removed
            ? null
            : () => context.push('/reviews/${r.id}/edit'),
        onDelete: r.status == ReviewStatus.removed ? null : () => _delete(r),
      ),
    );
  }
}
