import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import 'place_picker_sheet.dart';
import 'place_provider.dart';

/// Chip showing the current place; tapping opens the picker.
class PlaceChip extends ConsumerWidget {
  const PlaceChip({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final place = ref.watch(effectivePlaceProvider);
    return Semantics(
      button: true,
      label: 'Place: ${place.label}. Change place',
      child: ActionChip(
        avatar: Icon(place.isWorldwide ? Icons.public_rounded : Icons.place_outlined, size: 18),
        label: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 220),
          child: Text(place.label, overflow: TextOverflow.ellipsis),
        ),
        materialTapTargetSize: MaterialTapTargetSize.padded,
        onPressed: () => showPlacePicker(context),
      ),
    );
  }
}

/// "Viewing PLACE · Back to my area", only while the view is widened.
class ViewingBanner extends ConsumerWidget {
  const ViewingBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(placeProvider);
    if (!state.isWidened) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      color: AppColors.navy50,
      child: Row(
        children: [
          Expanded(
            child: Text(
              'Viewing ${state.effective.shortName} ·',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ),
          TextButton(
            onPressed: () => ref.read(placeProvider.notifier).backToMyArea(),
            child: const Text('Back to my area'),
          ),
        ],
      ),
    );
  }
}
