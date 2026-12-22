import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/constants/limits.dart';
import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/review_repository.dart';
import '../domain/review_models.dart';
import 'reviews_providers.dart';
import 'widgets/photo_attachments.dart';

/// `/reviews/new?businessId=&listingId=&businessName=` and `/reviews/:id/edit`.
class ReviewFormScreen extends ConsumerWidget {
  const ReviewFormScreen({
    super.key,
    this.businessId,
    this.listingId,
    this.targetName,
    this.reviewId,
  });

  final String? businessId;
  final String? listingId;
  final String? targetName;

  /// Set for editing.
  final String? reviewId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final id = reviewId;
    Widget body;
    if (id != null) {
      body = AsyncValueView<Review>(
        value: ref.watch(reviewByIdProvider(id)),
        onRetry: () => ref.invalidate(reviewByIdProvider(id)),
        loading: const SkeletonList(),
        data: (r) => ReviewForm(existing: r, targetName: r.targetName ?? targetName),
      );
    } else if (businessId == null && listingId == null) {
      body = const EmptyState(
        title: 'Nothing to review',
        message: 'Open a business and tap Write a review.',
        icon: Icons.rate_review_outlined,
      );
    } else {
      body = ReviewForm(businessId: businessId, listingId: listingId, targetName: targetName);
    }
    return AuthGate(
      message: 'Sign in to write a review.',
      child: Scaffold(
        appBar: AppBar(title: Text(id != null ? 'Edit review' : 'Write a review')),
        body: SafeArea(child: body),
      ),
    );
  }
}

class ReviewForm extends ConsumerStatefulWidget {
  const ReviewForm({super.key, this.existing, this.businessId, this.listingId, this.targetName});

  final Review? existing;
  final String? businessId;
  final String? listingId;
  final String? targetName;

  @override
  ConsumerState<ReviewForm> createState() => _ReviewFormState();
}

class _ReviewFormState extends ConsumerState<ReviewForm> {
  late int _rating = widget.existing?.rating ?? 0;
  late final _body = TextEditingController(text: widget.existing?.body ?? '');
  late List<String> _photos = [
    for (final p in widget.existing?.photos ?? const <ReviewPhoto>[]) p.url,
  ];
  bool _uploading = false;
  bool _submitting = false;
  bool _showErrors = false;
  String? _apiError;
  String? _bodyApiError;

  bool get _editing => widget.existing != null;

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  String? get _ratingError => _showErrors ? ReviewValidation.rating(_rating) : null;
  String? get _bodyError => _bodyApiError ?? ReviewValidation.body(_body.text);

  Future<void> _submit() async {
    setState(() {
      _showErrors = true;
      _apiError = null;
      _bodyApiError = null;
    });
    if (ReviewValidation.rating(_rating) != null || ReviewValidation.body(_body.text) != null) {
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _apiError = 'You need internet to post a review.');
      return;
    }
    setState(() => _submitting = true);
    final repo = ref.read(reviewRepositoryProvider);
    try {
      final Review saved;
      if (_editing) {
        saved = await repo.update(
          widget.existing!.id,
          rating: _rating,
          body: _body.text,
          photoUrls: _photos,
        );
      } else {
        saved = await repo.create(
          businessId: widget.businessId,
          listingId: widget.listingId,
          rating: _rating,
          body: _body.text,
          photoUrls: _photos,
        );
      }
      invalidateReviews(ref);
      if (!mounted) return;
      AppToast.show(
        context,
        saved.isChecking
            ? 'Thanks! Your review is being checked and will appear soon.'
            : (_editing ? 'Your review was updated.' : 'Your review is posted.'),
      );
      _leave();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _apiError = e.message;
        _bodyApiError = e.fieldError('body');
      });
    } catch (e) {
      if (mounted) setState(() => _apiError = friendlyError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _leave() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/account/reviews');
    }
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this review?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (!ok || !mounted) return;
    setState(() => _submitting = true);
    try {
      await ref.read(reviewRepositoryProvider).delete(widget.existing!.id);
      invalidateReviews(ref);
      if (!mounted) return;
      AppToast.show(context, 'Your review was deleted.');
      _leave();
    } catch (e) {
      if (mounted) setState(() => _apiError = friendlyError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.fromLTRB(16, 16, 16, 24 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (widget.targetName != null && widget.targetName!.isNotEmpty)
            Text(widget.targetName!, style: t.titleLarge?.copyWith(fontWeight: FontWeight.w600)),
          if (widget.existing?.isChecking == true) ...[
            const SizedBox(height: 8),
            const AppBadge('Checking', tone: BadgeTone.warning),
          ],
          const SizedBox(height: 16),
          Text.rich(
            TextSpan(
              text: 'Your rating',
              style: t.labelLarge,
              children: const [
                TextSpan(
                  text: ' *',
                  style: TextStyle(color: AppColors.brand600),
                ),
              ],
            ),
          ),
          StarRating(
            rating: _rating.toDouble(),
            size: 32,
            onChanged: _submitting ? null : (v) => setState(() => _rating = v),
          ),
          if (_ratingError != null)
            Text(_ratingError!, style: const TextStyle(color: AppColors.danger, fontSize: 12)),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Your review',
            controller: _body,
            maxLines: 6,
            maxLength: FormLimits.reviewBodyMax,
            showCounter: true,
            hint: 'What was it like? Share details that help others.',
            errorText: _bodyError,
            enabled: !_submitting,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 16),
          PhotoAttachments(
            urls: _photos,
            max: FormLimits.reviewPhotosMax,
            onChanged: (u) => setState(() => _photos = u),
            onBusyChanged: (b) => setState(() => _uploading = b),
          ),
          if (_apiError != null) ...[
            const SizedBox(height: 16),
            Semantics(
              liveRegion: true,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(_apiError!, style: const TextStyle(color: Color(0xFFB91C1C))),
              ),
            ),
          ],
          const SizedBox(height: 24),
          AppButton(
            label: _uploading ? 'Uploading photos…' : (_editing ? 'Save changes' : 'Post review'),
            loading: _submitting,
            onPressed: _uploading ? null : _submit,
          ),
          if (_editing) ...[
            const SizedBox(height: 12),
            AppButton(
              label: 'Delete review',
              variant: AppButtonVariant.outline,
              onPressed: _submitting ? null : _delete,
            ),
          ],
        ],
      ),
    );
  }
}
