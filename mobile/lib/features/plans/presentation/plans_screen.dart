import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../businesses/presentation/my_business_providers.dart';
import '../../maps/presentation/place_provider.dart';
import '../data/plans_repository.dart';

/// Country used for the price lookup: the account's, else the chosen place's.
final planCountryProvider = Provider<String?>((ref) {
  final fromUser = ref.watch(currentUserProvider)?.countryCode;
  final code = (fromUser != null && fromUser.trim().isNotEmpty)
      ? fromUser
      : ref.watch(effectivePlaceProvider).countryCode;
  final c = code?.trim().toUpperCase();
  return c != null && RegExp(r'^[A-Z]{2}$').hasMatch(c) ? c : null;
});

final planPricesProvider = FutureProvider.autoDispose<PlanPrices?>((ref) async {
  final country = ref.watch(planCountryProvider);
  if (country == null) return null;
  return ref.watch(plansRepositoryProvider).prices(country);
});

// Word for word from the website's plan comparison (BL 6.4).
const planFreeFeatures = [
  '1 category',
  'Any service area (city, region, country or worldwide)',
  'Call, Email, WhatsApp, SMS and chat, 1 phone number and 1 WhatsApp number',
  '3 gallery photos',
  '5 products',
  '1 link (your website)',
  'Price range, facilities, opening hours',
  'See customer requests (summary only)',
  'Post up to 3 requests a day',
];
const planPaidFeatures = [
  'Up to 4 categories',
  'Up to 5 named phone numbers, besides the primary',
  'Up to 200 gallery photos',
  'Named albums',
  '25 products',
  'Up to 10 links',
  'Up to 10 FAQs',
  'Read customer requests in full, and reply',
  'Post up to 10 requests a day',
];
const planExtraFeatures = [
  'Offers, Events, Auctions and Business Opportunities',
  'You pay only for the days each one is shown. This is not part of the plan price',
  'Up to 180 days at a time',
];

/// `/plans`: Free vs Paid, read-only. There is no purchase endpoint on the
/// backend, so nothing here takes payment.
class PlansScreen extends ConsumerWidget {
  const PlansScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final prices = ref.watch(planPricesProvider);
    final mine = ref.watch(myBusinessProvider).value;
    return Scaffold(
      appBar: AppBar(title: const Text('Plans')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'Listing is free. Upgrade to the Paid Plan when you want more room for photos, products and categories.',
              style: t.bodyLarge,
            ),
            const SizedBox(height: 4),
            Text(
              'Every account holds one listing, Free or Paid.',
              style: t.bodyMedium?.copyWith(color: AppColors.muted),
            ),
            if (mine != null) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Text('Your current plan: ', style: t.bodyMedium),
                  AppBadge(
                    mine.isPaid ? 'Paid' : 'Free',
                    key: const Key('current-plan-badge'),
                    tone: mine.isPaid ? BadgeTone.success : BadgeTone.navy,
                  ),
                ],
              ),
            ],
            const SizedBox(height: 16),
            _PriceBlock(prices: prices, onRetry: () => ref.invalidate(planPricesProvider)),
            const SizedBox(height: 16),
            const _PlanList(
              key: Key('plan-free'),
              title: 'Free: your listing gets',
              items: planFreeFeatures,
            ),
            const SizedBox(height: 12),
            const _PlanList(
              key: Key('plan-paid'),
              title: 'Paid: everything in Free, plus',
              items: planPaidFeatures,
              highlight: true,
            ),
            const SizedBox(height: 12),
            const _PlanList(
              title: 'Extra, bought separately (Free and Paid)',
              items: planExtraFeatures,
            ),
            const SizedBox(height: 16),
            AppCard(
              key: const Key('plans-store-note'),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.storefront_outlined, color: AppColors.navy700),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Paid plans are bought in the NAAMPATA app store. In-app purchase is coming soon.',
                      style: t.bodyMedium,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'NAAMPATA never asks for card details anywhere.',
              style: t.bodySmall?.copyWith(color: AppColors.muted),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _PriceBlock extends StatelessWidget {
  const _PriceBlock({required this.prices, required this.onRetry});
  final AsyncValue<PlanPrices?> prices;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    if (prices.isLoading && !prices.hasValue) return const Skeleton(height: 96, radius: 16);
    if (prices.hasError && !prices.hasValue) {
      return AppCard(
        key: const Key('plans-price-error'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              "Couldn't load prices",
              style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 4),
            Text(friendlyError(prices.error), style: t.bodyMedium),
            const SizedBox(height: 8),
            AppButton(
              label: 'Try again',
              variant: AppButtonVariant.outline,
              expand: false,
              onPressed: onRetry,
            ),
          ],
        ),
      );
    }
    final p = prices.value;
    if (p == null) {
      return Text(
        'Prices are shown in the NAAMPATA app store.',
        key: const Key('plans-no-price'),
        style: t.bodyMedium?.copyWith(color: AppColors.muted),
      );
    }
    return Column(
      key: const Key('plans-prices'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: _PriceCard(label: 'Paid Plan · Monthly', amount: p.monthly, unit: '/ month'),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _PriceCard(
                label: 'Paid Plan · Yearly',
                amount: p.yearly,
                unit: '/ year',
                note: '${p.yearlyPerMonth} / month, billed yearly',
                badge: p.savePercent == null ? null : 'Save ${p.savePercent}%',
                highlight: true,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          'Price shown in your currency. Final price is confirmed in the app store.',
          style: t.bodySmall?.copyWith(color: AppColors.muted),
        ),
      ],
    );
  }
}

class _PriceCard extends StatelessWidget {
  const _PriceCard({
    required this.label,
    required this.amount,
    required this.unit,
    this.note,
    this.badge,
    this.highlight = false,
  });
  final String label;
  final String amount;
  final String unit;
  final String? note;
  final String? badge;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: highlight ? AppColors.brand500 : AppColors.line,
          width: highlight ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: t.bodySmall?.copyWith(color: AppColors.muted)),
          const SizedBox(height: 4),
          Text(
            amount,
            style: t.titleLarge?.copyWith(fontWeight: FontWeight.w800, color: AppColors.navy900),
          ),
          Text(unit, style: t.bodySmall?.copyWith(color: AppColors.muted)),
          if (note != null) Text(note!, style: t.bodySmall),
          if (badge != null) ...[
            const SizedBox(height: 6),
            AppBadge(badge!, tone: BadgeTone.brand),
          ],
        ],
      ),
    );
  }
}

class _PlanList extends StatelessWidget {
  const _PlanList({super.key, required this.title, required this.items, this.highlight = false});
  final String title;
  final List<String> items;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: highlight ? AppColors.navy900 : AppColors.line,
          width: highlight ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: t.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          for (final i in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icon(Icons.check_rounded, size: 18, color: AppColors.success),
                  ),
                  const SizedBox(width: 8),
                  Expanded(child: Text(i, style: t.bodyMedium)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
