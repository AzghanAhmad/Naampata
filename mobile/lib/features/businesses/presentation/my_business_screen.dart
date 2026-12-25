import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../profile/presentation/url_opener.dart';
import '../domain/hours.dart';
import '../domain/my_business_models.dart';
import 'my_business_providers.dart';

/// Website paths (frontend-user routes).
const siteCreateBusinessPath = '/account/business/new';
const siteManageBusinessPath = '/account/business';
const siteInboxPath = '/account/business/inbox';
const siteRequestsPath = '/account/business/requests';

BadgeTone statusTone(String status) => switch (status) {
  'LIVE' => BadgeTone.success,
  'PENDING' => BadgeTone.warning,
  'DRAFT' => BadgeTone.neutral,
  'REJECTED' || 'SUSPENDED' || 'DELETED' => BadgeTone.danger,
  _ => BadgeTone.neutral,
};

/// `/my-business` (protected by the router).
class MyBusinessScreen extends ConsumerWidget {
  const MyBusinessScreen({super.key});

  Future<void> _open(BuildContext context, WidgetRef ref, String path) async {
    final site = ref.read(appConfigProvider).siteUrl;
    final ok = await ref.read(urlOpenerProvider)(Uri.parse('$site$path'));
    if (!ok && context.mounted) {
      AppToast.show(context, "We couldn't open the website.", error: true);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final biz = ref.watch(myBusinessProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('My business')),
      body: SafeArea(
        child: biz.when(
          loading: () => ListView(
            padding: const EdgeInsets.all(16),
            children: const [
              Skeleton(height: 140, radius: 16),
              SizedBox(height: 16),
              Skeleton(height: 24, width: 220),
              SizedBox(height: 12),
              Skeleton(height: 90, radius: 16),
            ],
          ),
          error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(myBusinessProvider)),
          data: (b) => RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(myBusinessProvider);
              ref.invalidate(myBusinessRequestsUnreadProvider);
              try {
                await ref.read(myBusinessProvider.future);
              } catch (_) {}
            },
            child: b == null
                ? _NoBusiness(onCreate: () => _open(context, ref, siteCreateBusinessPath))
                : _Summary(business: b, onOpen: (path) => _open(context, ref, path)),
          ),
        ),
      ),
    );
  }
}

class _NoBusiness extends StatelessWidget {
  const _NoBusiness({required this.onCreate});
  final VoidCallback onCreate;

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(24),
      children: [
        const SizedBox(height: 24),
        const Icon(Icons.storefront_outlined, size: 56, color: AppColors.muted),
        const SizedBox(height: 16),
        Text(
          'You have no business listed yet',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        const Text(
          'Listed a business on the website? Pull down to refresh and it shows up here.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.muted),
        ),
        const SizedBox(height: 24),
        AppButton(
          label: 'List your business on the website',
          icon: Icons.open_in_new_rounded,
          onPressed: onCreate,
        ),
        const SizedBox(height: 12),
        const Text(
          'You will be asked to sign in on the website the first time.',
          key: Key('list-business-note'),
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.muted),
        ),
        const SizedBox(height: 8),
        const Text(
          'Creating and editing a business is done on the website for now.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.muted),
        ),
      ],
    );
  }
}

class _Summary extends ConsumerWidget {
  const _Summary({required this.business, required this.onOpen});
  final MyBusiness business;
  final void Function(String path) onOpen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = business;
    final t = Theme.of(context).textTheme;
    final hint = businessStatusHint(b.status);
    final reason = b.status == 'REJECTED'
        ? b.rejectedReason
        : b.status == 'SUSPENDED'
        ? b.suspendedReason
        : null;
    final unread = ref.watch(myBusinessRequestsUnreadProvider);
    final phone = formatPhoneDisplay(b.contactPhone, countryCode: b.location.countryCode);
    String? hoursText;
    if (b.hours != null) {
      try {
        hoursText = hoursSummary(b.hours!, cityName: b.location.cityName)?.text;
      } catch (_) {}
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
      children: [
        _HeaderImages(business: b),
        const SizedBox(height: 12),
        Text(
          b.name,
          key: const Key('biz-name'),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700, fontSize: 22),
        ),
        if (b.tagline != null)
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(b.tagline!, style: t.bodyMedium?.copyWith(color: AppColors.muted)),
          ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            AppBadge(businessStatusLabel(b.status), tone: statusTone(b.status), dot: true),
            AppBadge(
              b.isPaid ? 'PAID' : 'FREE',
              tone: b.isPaid ? BadgeTone.brand : BadgeTone.neutral,
            ),
            if (b.roleLabel != null) AppBadge(b.roleLabel!, tone: BadgeTone.navy),
          ],
        ),
        if (hint != null || reason != null) ...[
          const SizedBox(height: 8),
          Text([?hint, ?reason].join(' '), style: t.bodySmall?.copyWith(color: AppColors.muted)),
        ],
        const SizedBox(height: 16),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (b.categoryName != null) _Row(Icons.category_outlined, b.categoryName!),
              if (b.code != null) _Row(Icons.tag_rounded, 'Code ${b.code}'),
              _Row(
                Icons.star_rounded,
                b.ratingCount > 0 ? ratingText(b.ratingAverage, b.ratingCount) : 'No reviews yet',
              ),
              if (b.locationLine.isNotEmpty) _Row(Icons.place_outlined, b.locationLine),
              if (phone.isNotEmpty) _Row(Icons.phone_outlined, phone),
              if (b.contactEmail != null) _Row(Icons.mail_outline_rounded, b.contactEmail!),
              if (hoursText != null) _Row(Icons.schedule_rounded, hoursText),
            ],
          ),
        ),
        const SizedBox(height: 16),
        _StatsCard(businessId: b.id),
        const SizedBox(height: 16),
        _ActionButton(
          key: const Key('view-public'),
          label: 'View public page',
          icon: Icons.visibility_outlined,
          style: _ActionStyle.primary,
          onPressed: b.isLive ? () => context.push('/business/${b.slug}') : null,
        ),
        if (!b.isLive)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              'The public page is available once your business is Live.',
              style: t.bodySmall?.copyWith(color: AppColors.muted),
            ),
          ),
        const SizedBox(height: 12),
        _ActionButton(
          label: 'Reviews',
          icon: Icons.star_outline_rounded,
          onPressed: b.slug.isEmpty ? null : () => context.push('/business/${b.slug}/reviews'),
        ),
        const SizedBox(height: 12),
        _ActionButton(
          label: 'Customer messages (website)',
          icon: Icons.chat_bubble_outline_rounded,
          onPressed: () => onOpen(siteInboxPath),
        ),
        const SizedBox(height: 12),
        _ActionButton(
          key: const Key('requests-button'),
          label: unread.maybeWhen(
            data: (n) => n > 0 ? 'Requests from customers ($n new)' : 'Requests from customers',
            orElse: () => 'Requests from customers',
          ),
          icon: Icons.assignment_outlined,
          onPressed: () => onOpen(siteRequestsPath),
        ),
        const SizedBox(height: 12),
        _ActionButton(
          key: const Key('plan-button'),
          label: 'Plan',
          icon: Icons.workspace_premium_outlined,
          style: _ActionStyle.tonal,
          onPressed: () => context.push('/plans'),
        ),
        const SizedBox(height: 12),
        _ActionButton(
          label: 'Manage business on the website',
          icon: Icons.open_in_new_rounded,
          style: _ActionStyle.tonal,
          onPressed: () => onOpen(siteManageBusinessPath),
        ),
        const SizedBox(height: 16),
        Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
          child: Text(
            'Editing details, photos, posts and your plan is done on the website for now.',
            textAlign: TextAlign.center,
            style: t.bodySmall?.copyWith(color: AppColors.muted),
          ),
        ),
      ],
    );
  }
}

/// Cover (fixed 150, cover-fit, neutral placeholder) with a 72 dp circular
/// logo overlapping its bottom-left edge by half; the reserved 36 dp below
/// the cover holds the lower half of the avatar so no text is overlapped.
class _HeaderImages extends StatelessWidget {
  const _HeaderImages({required this.business});
  final MyBusiness business;

  static const coverHeight = 150.0;
  static const avatar = 72.0;

  @override
  Widget build(BuildContext context) {
    final b = business;
    final initial = b.name.trim().isEmpty ? '?' : b.name.trim().characters.first.toUpperCase();
    return SizedBox(
      height: coverHeight + avatar / 2,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned(
            left: 0,
            right: 0,
            top: 0,
            height: coverHeight,
            child: ClipRRect(
              key: const Key('biz-cover'),
              borderRadius: BorderRadius.circular(16),
              child: ColoredBox(
                color: AppColors.slate100,
                child: NetworkImageBox(
                  url: b.coverUrl,
                  width: double.infinity,
                  height: coverHeight,
                  radius: 0,
                  fit: BoxFit.cover,
                  fallbackIcon: Icons.storefront_outlined,
                  semanticLabel: 'Cover photo',
                ),
              ),
            ),
          ),
          Positioned(
            left: 16,
            bottom: 0,
            child: Container(
              key: const Key('biz-logo'),
              width: avatar,
              height: avatar,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: AppColors.brand100,
                border: Border.all(color: Colors.white, width: 3),
              ),
              child: ClipOval(
                child: b.logoUrl == null
                    ? Center(
                        child: Text(
                          initial,
                          style: const TextStyle(
                            fontSize: 28,
                            fontWeight: FontWeight.w800,
                            color: AppColors.brand700,
                          ),
                        ),
                      )
                    : NetworkImageBox(
                        url: b.logoUrl,
                        width: avatar,
                        height: avatar,
                        radius: 0,
                        fit: BoxFit.cover,
                        fallbackIcon: Icons.storefront_outlined,
                        semanticLabel: 'Logo',
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

enum _ActionStyle { primary, outline, tonal }

/// Full-width 52 dp button: icon pinned left, label centred.
class _ActionButton extends StatelessWidget {
  const _ActionButton({
    super.key,
    required this.label,
    required this.icon,
    required this.onPressed,
    this.style = _ActionStyle.outline,
  });
  final String label;
  final IconData icon;
  final VoidCallback? onPressed;
  final _ActionStyle style;

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(12));
    const size = Size.fromHeight(52);
    final child = Stack(
      alignment: Alignment.center,
      children: [
        Align(alignment: Alignment.centerLeft, child: Icon(icon, size: 20)),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Text(
            label,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
    final textStyle = const TextStyle(fontWeight: FontWeight.w600, fontSize: 15);
    return SizedBox(
      width: double.infinity,
      height: 52,
      child: switch (style) {
        _ActionStyle.primary => FilledButton(
          onPressed: onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.brand600,
            foregroundColor: Colors.white,
            minimumSize: size,
            shape: shape,
            textStyle: textStyle,
          ),
          child: child,
        ),
        _ActionStyle.tonal => FilledButton.tonal(
          onPressed: onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.navy50,
            foregroundColor: AppColors.navy900,
            minimumSize: size,
            shape: shape,
            textStyle: textStyle,
          ),
          child: child,
        ),
        _ActionStyle.outline => OutlinedButton(
          onPressed: onPressed,
          style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.ink,
            side: const BorderSide(color: AppColors.line),
            minimumSize: size,
            shape: shape,
            textStyle: textStyle,
          ),
          child: child,
        ),
      },
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(width: 24, child: Icon(icon, size: 20, color: AppColors.navy700)),
        const SizedBox(width: 12),
        Expanded(child: Text(text, maxLines: 2, overflow: TextOverflow.ellipsis)),
      ],
    ),
  );
}

class _StatsCard extends ConsumerWidget {
  const _StatsCard({required this.businessId});
  final String businessId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final window = ref.watch(statsWindowProvider);
    final stats = ref.watch(myBusinessStatsProvider(businessId));
    return AppCard(
      key: const Key('stats-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Activity',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            height: 48,
            child: SegmentedButton<String>(
              showSelectedIcon: false,
              style: SegmentedButton.styleFrom(
                minimumSize: const Size.fromHeight(48),
                textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                selectedBackgroundColor: AppColors.brand100,
                selectedForegroundColor: AppColors.brand700,
              ),
              segments: [
                for (final (v, label) in statsWindows) ButtonSegment(value: v, label: Text(label)),
              ],
              selected: {window},
              onSelectionChanged: (s) => ref.read(statsWindowProvider.notifier).set(s.first),
            ),
          ),
          const SizedBox(height: 12),
          stats.when(
            loading: () => const Skeleton(height: 60, radius: 12),
            error: (e, _) => Row(
              children: [
                Expanded(child: Text(friendlyError(e))),
                TextButton(
                  onPressed: () => ref.invalidate(myBusinessStatsProvider(businessId)),
                  child: const Text('Retry'),
                ),
              ],
            ),
            data: (s) {
              final items = <(String, int?)>[
                ('Views', s.views),
                ('Visitors', s.visitors),
                ('Saves', s.saves),
                ('Contacts', s.contacts),
                ('Shares', s.shares),
              ].where((e) => e.$2 != null).toList();
              if (items.isEmpty) return const Text('No activity data yet.');
              return LayoutBuilder(
                builder: (context, c) {
                  const gap = 12.0;
                  final cols = c.maxWidth >= 280 ? 3 : 2;
                  final cell = (c.maxWidth - gap * (cols - 1)) / cols;
                  return Wrap(
                    key: const Key('stats-grid'),
                    spacing: gap,
                    runSpacing: 16,
                    children: [
                      for (final (label, n) in items)
                        SizedBox(
                          width: cell,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerLeft,
                                child: Text(
                                  compactCount(n!),
                                  style: const TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.navy900,
                                  ),
                                ),
                              ),
                              Text(label, style: const TextStyle(color: AppColors.muted)),
                            ],
                          ),
                        ),
                    ],
                  );
                },
              );
            },
          ),
        ],
      ),
    );
  }
}
