import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../saved/presentation/saved_providers.dart';
import '../../search/data/search_repository.dart';
import '../data/business_repository.dart';
import '../domain/business_models.dart';
import 'business_providers.dart';
import 'business_sections.dart';

/// Public business page by slug.
class BusinessScreen extends ConsumerWidget {
  const BusinessScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(businessProvider(slug));
    final notFound =
        value.hasError &&
        value.error is ApiException &&
        (value.error as ApiException).kind == ApiErrorKind.notFound;
    return Scaffold(
      appBar: AppBar(),
      body: notFound
          ? EmptyState(
              title: "We couldn't find this business",
              message: 'It may have moved, or it is no longer listed.',
              icon: Icons.storefront_outlined,
              actionLabel: 'Search businesses',
              onAction: () => context.go(Routes.search),
            )
          : AsyncValueView<BusinessDetail>(
              value: value,
              onRetry: () => ref.invalidate(businessProvider(slug)),
              loading: const LoadingView(),
              data: (b) => BusinessBody(business: b),
            ),
    );
  }
}

class BusinessBody extends ConsumerStatefulWidget {
  const BusinessBody({super.key, required this.business});
  final BusinessDetail business;

  @override
  ConsumerState<BusinessBody> createState() => _BusinessBodyState();
}

class _BusinessBodyState extends ConsumerState<BusinessBody> {
  @override
  void initState() {
    super.initState();
    // Once per opening of the page; failures are ignored by the repository.
    Future.microtask(() {
      if (mounted) {
        ref.read(businessRepositoryProvider).recordView(widget.business.id);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.business;
    final t = Theme.of(context).textTheme;
    final tree = ref.watch(categoriesProvider).value;
    final categoryPath = b.category == null
        ? null
        : (tree?.pathOf(b.category!.id) ?? b.category!.name);
    final truth = b.truthLine();
    return ListView(
      padding: const EdgeInsets.only(bottom: 40),
      children: [
        _Header(business: b),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(b.name, style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
              if (b.tagline != null)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(b.tagline!, style: t.bodyLarge?.copyWith(color: AppColors.muted)),
                ),
              const SizedBox(height: 8),
              if (categoryPath != null && categoryPath.isNotEmpty)
                Text(categoryPath, style: t.bodyMedium),
              if (b.areaCity.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Row(
                    children: [
                      const Icon(Icons.place_outlined, size: 16, color: AppColors.muted),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          b.areaCity,
                          style: t.bodyMedium?.copyWith(color: AppColors.muted),
                        ),
                      ),
                    ],
                  ),
                ),
              if (b.ratingCount > 0 && b.ratingAverage != null) ...[
                const SizedBox(height: 6),
                Row(
                  children: [
                    StarRating(rating: b.ratingAverage!, size: 18),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(ratingText(b.ratingAverage, b.ratingCount), style: t.bodyMedium),
                    ),
                  ],
                ),
              ],
              if (truth.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(truth, style: t.bodySmall?.copyWith(color: AppColors.muted)),
                ),
              const SizedBox(height: 16),
              BusinessActions(business: b),
              const SizedBox(height: 16),
              ContactSection(business: b),
              if (b.description != null) ...[
                const SizedBox(height: 24),
                SectionHeader('About'),
                Text(b.description!, style: t.bodyLarge),
              ],
              if (b.products.isNotEmpty) ...[
                const SizedBox(height: 24),
                SectionHeader('Products and services'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [for (final p in b.products) Chip(label: Text(p))],
                ),
              ],
              if (b.gallery.isNotEmpty) ...[
                const SizedBox(height: 24),
                SectionHeader('Photos'),
                PhotosSection(business: b),
              ],
              DetailsSection(business: b),
              if (b.hours != null && b.hours!.hasAny) ...[
                const SizedBox(height: 24),
                HoursCard(business: b),
              ],
              const SizedBox(height: 24),
              LocationSection(business: b),
              PostsSection(business: b),
              const SizedBox(height: 24),
              ReviewsSummary(business: b),
              const SizedBox(height: 16),
              Text(
                'NAAMPATA does not guarantee any business. Check details before you decide or pay.',
                style: t.bodySmall?.copyWith(color: AppColors.muted),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context) {
    final b = business;
    return SizedBox(
      height: 190,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(
            bottom: 40,
            child: b.coverUrl != null
                ? NetworkImageBox(
                    url: b.coverUrl,
                    radius: 0,
                    semanticLabel: '${b.name} cover photo',
                  )
                : const ColoredBox(color: AppColors.navy900),
          ),
          Positioned(
            left: 16,
            bottom: 0,
            child: Container(
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.line, width: 2),
              ),
              child: NetworkImageBox(
                url: b.logoUrl,
                width: 80,
                height: 80,
                radius: 14,
                fallbackIcon: Icons.storefront_outlined,
                semanticLabel: '${b.name} logo',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Save / Follow / Share / Chat / Report.
class BusinessActions extends ConsumerStatefulWidget {
  const BusinessActions({super.key, required this.business});
  final BusinessDetail business;

  @override
  ConsumerState<BusinessActions> createState() => _BusinessActionsState();
}

class _BusinessActionsState extends ConsumerState<BusinessActions> {
  bool _saving = false;
  bool _following = false;

  String get _here => '/business/${widget.business.slug}';

  /// Asks guests to sign in; returns true when the user is signed in.
  Future<bool> _requireSignIn(String why) async {
    if (ref.read(currentUserProvider) != null) return true;
    final go = await showConfirmDialog(
      context,
      title: 'Sign in to continue',
      message: why,
      confirmLabel: 'Sign in',
    );
    if (go && mounted) context.push(Routes.loginReturning(_here));
    return false;
  }

  Future<void> _toggle({required bool follow, required bool current}) async {
    if (!await _requireSignIn(
      follow ? 'Sign in to follow this business.' : 'Sign in to save this business.',
    )) {
      return;
    }
    if (!mounted) return;
    if (!ref.read(isOnlineProvider)) {
      AppToast.show(context, 'You need internet to do that.', error: true);
      return;
    }
    setState(() => follow ? _following = true : _saving = true);
    try {
      final repo = ref.read(businessRepositoryProvider);
      if (follow) {
        await repo.setFollowing(widget.business.id, !current);
      } else {
        await repo.setSaved(widget.business.id, !current);
      }
      ref.invalidate(businessEngagementProvider(widget.business.id));
      invalidateEngagementLists(ref);
      if (mounted) {
        AppToast.show(
          context,
          follow
              ? (current ? 'Unfollowed' : 'Following. The business can see its followers.')
              : (current ? 'Removed from saved' : 'Saved'),
        );
      }
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted) setState(() => follow ? _following = false : _saving = false);
    }
  }

  Future<void> _chat() async {
    final ok = await _requireSignIn('Sign in to chat with this business.');
    if (!ok || !mounted) return;
    context.push('/chat/new?businessId=${widget.business.id}');
  }

  Future<void> _share() async {
    final b = widget.business;
    final site = ref.read(appConfigProvider).siteUrl.replaceAll(RegExp(r'/+$'), '');
    final path = b.publicPath ?? '';
    final text = path.isEmpty ? b.name : '${b.name}\n$site$path';
    await SharePlus.instance.share(ShareParams(text: text, subject: b.name));
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.business;
    final eng = ref.watch(businessEngagementProvider(b.id)).value ?? const EngagementState();
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        AppButton(
          label: eng.saved ? 'Saved' : 'Save',
          icon: eng.saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
          variant: AppButtonVariant.outline,
          expand: false,
          loading: _saving,
          onPressed: () => _toggle(follow: false, current: eng.saved),
        ),
        if (!eng.ownsListing)
          AppButton(
            label: eng.following ? 'Following' : 'Follow',
            icon: eng.following
                ? Icons.notifications_active_rounded
                : Icons.notifications_none_rounded,
            variant: AppButtonVariant.outline,
            expand: false,
            loading: _following,
            onPressed: () => _toggle(follow: true, current: eng.following),
          ),
        AppButton(
          label: 'Share',
          icon: Icons.share_outlined,
          variant: AppButtonVariant.outline,
          expand: false,
          onPressed: _share,
        ),
        if (!eng.ownsListing)
          AppButton(
            label: 'Chat',
            icon: Icons.chat_bubble_outline_rounded,
            expand: false,
            onPressed: _chat,
          ),
        AppButton(
          label: 'Report',
          icon: Icons.flag_outlined,
          variant: AppButtonVariant.ghost,
          expand: false,
          onPressed: () => context.push('/report?targetType=BUSINESS&targetId=${b.id}'),
        ),
      ],
    );
  }
}
