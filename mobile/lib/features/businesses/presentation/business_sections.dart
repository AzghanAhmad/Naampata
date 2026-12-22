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
import '../../listings/presentation/listing_card.dart';
import '../../listings/presentation/listings_providers.dart';
import '../../maps/presentation/map_preview.dart';
import '../../maps/presentation/place_picker_sheet.dart';
import '../data/business_repository.dart';
import '../domain/business_models.dart';
import '../domain/hours.dart';
import 'widgets/contact_buttons.dart';
import 'widgets/photo_viewer.dart';

// ----------------------------------------------------------- contact ----

/// Phone numbers (formatted, with a report icon) and the contact buttons.
/// Shows only what the business has.
class ContactSection extends ConsumerWidget {
  const ContactSection({super.key, required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = business;
    final hasPhone = b.contactPhone != null;
    final hasWa = b.whatsapp != null;
    if (!hasPhone && !hasWa && b.contactEmail == null) return const SizedBox.shrink();
    final cc = b.location.countryCode;
    final t = Theme.of(context).textTheme;
    Widget numberRow(String label, String raw, String key) => Row(
      children: [
        Expanded(
          child: Text('$label: ${formatPhoneDisplay(raw, countryCode: cc)}', style: t.bodyMedium),
        ),
        IconButton(
          tooltip: 'Report this number',
          constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
          onPressed: () => showReportNumberSheet(context, businessId: b.id, numberKey: key),
          icon: const Icon(Icons.report_gmailerrorred_outlined, size: 20),
        ),
      ],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (hasPhone) numberRow('Phone', b.contactPhone!, 'PHONE'),
        if (hasWa) numberRow('WhatsApp', b.whatsapp!, 'WHATSAPP'),
        if (b.contactEmail != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text('Email: ${b.contactEmail}', style: t.bodyMedium),
          ),
        ContactButtons(
          phone: b.contactPhone,
          whatsapp: b.whatsapp,
          email: b.contactEmail,
          countryCode: cc,
        ),
      ],
    );
  }
}

Future<void> showReportNumberSheet(
  BuildContext context, {
  required String businessId,
  required String numberKey,
}) => showAppBottomSheet<void>(
  context,
  builder: (_) => _ReportNumberSheet(businessId: businessId, numberKey: numberKey),
);

class _ReportNumberSheet extends ConsumerStatefulWidget {
  const _ReportNumberSheet({required this.businessId, required this.numberKey});
  final String businessId;
  final String numberKey;

  @override
  ConsumerState<_ReportNumberSheet> createState() => _ReportNumberSheetState();
}

class _ReportNumberSheetState extends ConsumerState<_ReportNumberSheet> {
  String _reason = phoneReportReasons.first.$1;
  final _note = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (!ref.read(isOnlineProvider)) {
      AppToast.show(context, 'You need internet to send a report.', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await ref
          .read(businessRepositoryProvider)
          .reportPhone(
            widget.businessId,
            numberKey: widget.numberKey,
            reason: _reason,
            note: _note.text,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      AppToast.show(context, 'Thanks. We received your report.');
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        AppToast.error(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'Report this number',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          RadioGroup<String>(
            groupValue: _reason,
            onChanged: (v) => setState(() => _reason = v ?? _reason),
            child: Column(
              children: [
                for (final (value, label) in phoneReportReasons)
                  RadioListTile<String>(value: value, title: Text(label)),
              ],
            ),
          ),
          AppTextField(
            label: 'Note (optional)',
            controller: _note,
            maxLength: 300,
            showCounter: true,
            maxLines: 3,
          ),
          const SizedBox(height: 16),
          AppButton(label: 'Send report', loading: _busy, onPressed: _send),
        ],
      ),
    ),
  );
}

// ------------------------------------------------------------ photos ----

class PhotosSection extends StatelessWidget {
  const PhotosSection({super.key, required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context) {
    final urls = business.gallery;
    return SizedBox(
      height: 110,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: urls.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) => GestureDetector(
          onTap: () => showPhotoViewer(context, urls, initial: i),
          child: NetworkImageBox(
            url: urls[i],
            width: 140,
            height: 110,
            semanticLabel: '${business.name}, photo ${i + 1} of ${urls.length}',
          ),
        ),
      ),
    );
  }
}

// ----------------------------------------------------------- details ----

class DetailsSection extends StatelessWidget {
  const DetailsSection({super.key, required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context) {
    final b = business;
    final rows = <(String, Widget)>[
      if (b.languages.isNotEmpty) ('Languages', Text(b.languages.join(', '))),
      if (b.yearEstablished != null) ('Established', Text('${b.yearEstablished}')),
      if (b.priceRange != null) ('Price range', Text(priceRangeLabel(b.priceRange))),
      if (b.website != null)
        (
          'Website',
          InkWell(
            onTap: () {
              final uri = Uri.tryParse(b.website!);
              if (uri != null) launchUrl(uri, mode: LaunchMode.externalApplication);
            },
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 32),
              child: Text(
                b.website!,
                style: const TextStyle(color: AppColors.brand700, fontWeight: FontWeight.w600),
              ),
            ),
          ),
        ),
    ];
    if (rows.isEmpty) return const SizedBox.shrink();
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader('Details'),
          AppCard(
            child: Column(
              children: [
                for (final (label, value) in rows)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 110,
                          child: Text(label, style: t.bodySmall?.copyWith(color: AppColors.muted)),
                        ),
                        Expanded(
                          child: DefaultTextStyle(style: t.bodyMedium!, child: value),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ------------------------------------------------------------- hours ----

/// Hours card: status in the business's zone and, only when the viewer's
/// zone really differs, `Shown in <city> time`.
class HoursCard extends StatelessWidget {
  const HoursCard({super.key, required this.business, this.now, this.viewerOffset = deviceOffset});
  final BusinessDetail business;
  final DateTime? now;
  final Duration Function(DateTime at) viewerOffset;

  @override
  Widget build(BuildContext context) {
    final hours = business.hours!;
    final t = Theme.of(context).textTheme;
    final at = now ?? DateTime.now();
    final summary = hoursSummary(hours, at: at, viewerOffset: viewerOffset);
    final city = business.location.cityName;
    final showNote =
        city != null && viewerInOtherZone(hours.timezone, at: at, viewerOffset: viewerOffset);
    final days = [...hours.days]..sort((a, b) => ((a.day + 6) % 7).compareTo((b.day + 6) % 7));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader('Opening hours'),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (summary != null)
                Text(
                  summary.text,
                  style: t.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                    color: summary.open ? AppColors.success : AppColors.muted,
                  ),
                ),
              if (showNote)
                Text('Shown in $city time', style: t.bodySmall?.copyWith(color: AppColors.muted)),
              const SizedBox(height: 8),
              for (final d in days)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(width: 110, child: Text(dayNames[d.day], style: t.bodyMedium)),
                      Expanded(
                        child: Text(
                          d.open24h
                              ? 'Open 24 hours'
                              : (d.closed || d.ranges.isEmpty
                                    ? 'Closed'
                                    : d.ranges
                                          .map(
                                            (r) =>
                                                '${formatHoursTime(r.open)} – ${formatHoursTime(r.close)}',
                                          )
                                          .join(', ')),
                          style: t.bodyMedium,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------- location ----

class LocationSection extends ConsumerWidget {
  const LocationSection({super.key, required this.business, this.mapBuilder});
  final BusinessDetail business;
  final EmbeddedMapBuilder? mapBuilder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = business;
    final countries = ref.watch(countriesProvider).value;
    final countryName = countries?.where((c) => c.code == b.location.countryCode).firstOrNull?.name;
    final address = b.addressLine(countryName: countryName);
    final canMap = b.canShowPin;
    if (address.isEmpty && !canMap) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader('Location'),
        if (b.isHomeBased)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              'This business works from home, so only the area is shown.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
            ),
          ),
        MapPreview(
          address: address,
          latitude: canMap ? b.location.latitude : null,
          longitude: canMap ? b.location.longitude : null,
          mapBuilder: mapBuilder,
        ),
      ],
    );
  }
}

// ------------------------------------------------------------- posts ----

class PostsSection extends ConsumerWidget {
  const PostsSection({super.key, required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final posts = ref.watch(businessListingsProvider(business.id));
    final items = posts.value ?? const [];
    if (items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader('Offers, events and more'),
          for (final l in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: ListingCard(listing: l),
            ),
        ],
      ),
    );
  }
}

// ----------------------------------------------------------- reviews ----

class ReviewsSummary extends ConsumerWidget {
  const ReviewsSummary({super.key, required this.business});
  final BusinessDetail business;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = business;
    final t = Theme.of(context).textTheme;
    final name = Uri.encodeQueryComponent(b.name);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader('Reviews'),
        Row(
          children: [
            if (b.ratingCount > 0 && b.ratingAverage != null) ...[
              StarRating(rating: b.ratingAverage!, size: 20),
              const SizedBox(width: 8),
            ],
            Flexible(child: Text(ratingText(b.ratingAverage, b.ratingCount), style: t.bodyLarge)),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (b.ratingCount > 0)
              AppButton(
                label: 'See all reviews',
                variant: AppButtonVariant.outline,
                expand: false,
                onPressed: () => context.push(
                  '/business/${b.slug}/reviews?businessId=${b.id}&name=$name',
                  extra: {'businessId': b.id, 'name': b.name},
                ),
              ),
            AppButton(
              label: 'Write a review',
              expand: false,
              onPressed: () async {
                final target = '/reviews/new?businessId=${b.id}';
                if (ref.read(currentUserProvider) == null) {
                  final go = await showConfirmDialog(
                    context,
                    title: 'Sign in to continue',
                    message: 'Sign in to write a review.',
                    confirmLabel: 'Sign in',
                  );
                  if (go && context.mounted) context.push(Routes.loginReturning(target));
                  return;
                }
                if (context.mounted) context.push(target);
              },
            ),
          ],
        ),
      ],
    );
  }
}

/// Friendly text when the business page failed for a reason other than 404.
String businessLoadError(Object e) => friendlyError(e);
